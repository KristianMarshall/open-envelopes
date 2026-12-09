// Chromium's virtual WebAuthn authenticator, so passkey registration and
// login run through the real UI without a physical device.
//
// Registration is only open while no account exists, so the setup project
// registers the single test user and saves its passkey. Tests that need
// another session for that user import the saved passkey and sign in.
//
// The sign-in screen tries one passkey prompt by itself each time it opens.
// The virtual authenticator answers at once, so:
// - with the saved passkey in the authenticator when the screen opens, the
//   screen signs in by itself: `signIn(page, open)`;
// - to use the button or the email path, the authenticator must have no
//   passkey while the screen opens (`addVirtualAuthenticator`, or
//   `hidePasskey` before logging out), so the automatic try fails; then
//   `signInWithButton` waits for that try to end and the screen's autofill
//   request to reach the browser, adds the saved passkey and clicks. A
//   passkey added before the autofill's `navigator.credentials.get` would
//   answer it at once, signing in without the click.
// Each authenticator holds at most one passkey: credentials[0] is the one
// savePasskey saves. Tests that make other passkeys use another
// authenticator, in their own context, and never save it.
const fs = require("fs");
const path = require("path");
const { expect } = require("@playwright/test");

const { AUTH_DIR, TEST_SETUP_CODE } = require("./config.cjs");

const CREDENTIAL_FILE = path.join(AUTH_DIR, "passkey.json");
const SIGN_IN_HEADING = "Sign in to Open Envelopes";

const isApi = (pathname) => (response) => new URL(response.url()).pathname === pathname;

async function addVirtualAuthenticator(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  return { cdp, authenticatorId };
}

// Saves the passkey, including its signature counter. The server rejects a
// counter that hasn't increased, so save again after every sign-in.
async function savePasskey({ cdp, authenticatorId }) {
  const { credentials } = await cdp.send("WebAuthn.getCredentials", { authenticatorId });
  // .auth is gitignored, so it doesn't exist in a fresh checkout
  fs.mkdirSync(path.dirname(CREDENTIAL_FILE), { recursive: true });
  fs.writeFileSync(CREDENTIAL_FILE, JSON.stringify(credentials[0]));
}

async function addSavedCredential({ cdp, authenticatorId }) {
  await cdp.send("WebAuthn.addCredential", {
    authenticatorId,
    credential: JSON.parse(fs.readFileSync(CREDENTIAL_FILE, "utf8")),
  });
}

async function addSavedPasskey(page) {
  const authenticator = await addVirtualAuthenticator(page);
  await addSavedCredential(authenticator);
  return authenticator;
}

// Saves the passkey (its counter) and takes it out of the authenticator, so
// the next opening of the sign-in screen can't sign in by itself
async function hidePasskey(authenticator) {
  await savePasskey(authenticator);
  await authenticator.cdp.send("WebAuthn.clearCredentials", {
    authenticatorId: authenticator.authenticatorId,
  });
}

// Runs `open` (a goto, a click that leads to the sign-in screen) and waits
// for the screen's automatic try to sign in with the authenticator's passkey
async function signIn(page, open) {
  const verified = page.waitForResponse(isApi("/api/login/passkey/verify"));
  await open();
  if (!(await verified).ok()) throw new Error("The automatic passkey sign-in failed");
  await page.getByRole("heading", { name: SIGN_IN_HEADING }).waitFor({ state: "detached" });
}

// Counts the page's autofill requests (`navigator.credentials.get` with
// conditional mediation) in `window.autofillRequests`
function countAutofillRequests() {
  // about:blank has no navigator.credentials
  if (window.autofillRequests !== undefined || !navigator.credentials) return;
  window.autofillRequests = 0;
  const get = navigator.credentials.get.bind(navigator.credentials);
  navigator.credentials.get = (options) => {
    if (options?.mediation === "conditional") window.autofillRequests++;
    return get(options);
  };
}

// Opens the sign-in screen with `open` while the authenticator is empty,
// then signs in with the button (or, given `email`, the email path)
async function signInWithButton(page, authenticator, open, { email } = {}) {
  // In this document and any `open` loads
  await page.addInitScript(countAutofillRequests);
  await page.evaluate(countAutofillRequests);
  const autofillRequests = () => page.evaluate(() => window.autofillRequests ?? 0);
  const before = await autofillRequests();
  await open();
  await page.getByRole("heading", { name: SIGN_IN_HEADING }).waitFor();
  // The automatic try failed and the autofill request is waiting in the browser
  await expect
    .poll(autofillRequests, { message: "the sign-in screen starts its autofill request" })
    .toBeGreaterThan(before);
  await addSavedCredential(authenticator);
  const verified = page.waitForResponse(isApi("/api/login/passkey/verify"));
  if (email) {
    await page.getByLabel("Email or username").fill(email);
    await page.getByRole("button", { name: "Continue" }).click();
  } else {
    await page.getByRole("button", { name: "Sign in with passkey" }).click();
  }
  if (!(await verified).ok()) throw new Error("The passkey sign-in failed");
  await page.getByRole("heading", { name: SIGN_IN_HEADING }).waitFor({ state: "detached" });
}

// The first account, on the screen a fresh install shows, opened from the
// link the setup prints: its #setup= code fills the field and leaves the
// address. A wrong code is then refused; the right one is typed as a person
// might (lower case, no dashes).
async function registerFirstUser(page, email) {
  await page.goto(`/#setup=${TEST_SETUP_CODE}`);
  await page.getByRole("heading", { name: "Set up Open Envelopes" }).waitFor();
  if ((await page.getByLabel("Setup code").inputValue()) !== TEST_SETUP_CODE)
    throw new Error("The link's setup code didn't fill the field");
  await page.waitForURL((url) => url.hash === "");
  await page.getByLabel("Email or username").fill(email);
  await page.getByLabel("Setup code").fill("WRONG-CODE-0000");
  await page.getByRole("button", { name: "Create passkey" }).click();
  await page.getByRole("alert").filter({ hasText: "Wrong setup code" }).waitFor();
  await page.getByLabel("Setup code").fill(TEST_SETUP_CODE.replaceAll("-", "").toLowerCase());
  const verified = page.waitForResponse(isApi("/api/register/passkey/verify"));
  await page.getByRole("button", { name: "Create passkey" }).click();
  if (!(await verified).ok()) throw new Error("Registration failed");
  await page.getByRole("heading", { name: "Set up Open Envelopes" }).waitFor({ state: "detached" });
}

module.exports = {
  SIGN_IN_HEADING,
  addVirtualAuthenticator,
  addSavedPasskey,
  addSavedCredential,
  savePasskey,
  hidePasskey,
  signIn,
  signInWithButton,
  registerFirstUser,
};
