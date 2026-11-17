// Chromium's virtual WebAuthn authenticator, so passkey registration and
// login run through the real UI without a physical device.
//
// Registration is only open while no account exists, so the setup project
// registers the single test user and saves its passkey. Tests that need
// another session for that user import the saved passkey and sign in.
const fs = require("fs");
const path = require("path");

const { AUTH_DIR } = require("./config.cjs");

const CREDENTIAL_FILE = path.join(AUTH_DIR, "passkey.json");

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

async function addSavedPasskey(page) {
  const authenticator = await addVirtualAuthenticator(page);
  await authenticator.cdp.send("WebAuthn.addCredential", {
    authenticatorId: authenticator.authenticatorId,
    credential: JSON.parse(fs.readFileSync(CREDENTIAL_FILE, "utf8")),
  });
  return authenticator;
}

async function submitLoginForm(page, email, { register = false } = {}) {
  // On an install with no account the page opens in Register mode by itself
  await page.getByRole("heading", { name: register ? "Register" : "Sign In" }).waitFor();
  await page.getByLabel("Email or Username").fill(email);
  await page.getByRole("button", { name: "Submit" }).click();
  await page.getByLabel("Email or Username").waitFor({ state: "detached" });
}

module.exports = { addVirtualAuthenticator, addSavedPasskey, savePasskey, submitLoginForm };
