// The passkey ceremonies on @simplewebauthn/browser: signing in (by the
// button, the email path or the field's autofill) and making a passkey (the
// first account, a link, or one more for the signed-in user). Each is an
// options request, the browser's prompt and a verify request. Also the
// browser signal after removing a passkey (Settings > Users).
//
// The session holds one pending challenge, so every request goes through one
// queue: a click never asks for options while an earlier attempt's options or
// verify is still on its way. Only the newest sign-in attempt runs; an older
// one stops (with an AbortError) before its next step, and the browser's own
// prompt of an older one is cancelled by @simplewebauthn/browser when a newer
// one starts.
import {
  startAuthentication,
  startRegistration,
  browserSupportsWebAuthnAutofill,
  sendSignal,
  WebAuthnAbortService,
} from "@simplewebauthn/browser";
import { fetchWrapper } from "../../utils/api";

let queue = Promise.resolve();
let latestAttempt = 0;

const replaced = () => {
  const error = new Error("Replaced by a newer passkey request");
  error.name = "AbortError";
  return error;
};

// Posts after every earlier queued request has finished, unless `attempt`
// is no longer the newest by then
function post(attempt, url, body) {
  const request = queue.then(() => {
    if (attempt !== latestAttempt) throw replaced();
    return fetchWrapper({ method: "POST", url, body });
  });
  queue = request.catch(() => {});
  return request;
}

/**
 * Signs in with a passkey and resolves to the user's email or username.
 * Rejects with an AbortError when a newer attempt (or cancelPasskeyRequest)
 * replaced this one.
 * @param {Object} [how]
 * @param {string} [how.email] - Lists only that user's passkeys
 * @param {boolean} [how.autofill] - Waits for a pick in the field's autofill list
 */
export async function signInWithPasskey({ email, autofill = false } = {}) {
  const attempt = ++latestAttempt;
  const optionsJSON = await post(attempt, "login/passkey/options", email ? { email } : {});
  if (attempt !== latestAttempt) throw replaced();
  const credential = await startAuthentication({ optionsJSON, useBrowserAutofill: autofill });
  const answer = await post(attempt, "login/passkey/verify", credential);
  return answer.userEmail;
}

/**
 * Asks the signed-in user for one of their passkeys before something that
 * can't be undone, or before signing in another device: `${path}/options` with
 * `body`, the browser's prompt, then `${path}/verify` with the answer plus
 * `extra`. Resolves to the verify answer.
 */
export async function confirmWithPasskey(path, extra, body) {
  const attempt = ++latestAttempt;
  const optionsJSON = await post(attempt, `${path}/options`, body);
  const credential = await startAuthentication({ optionsJSON });
  return post(attempt, `${path}/verify`, { ...credential, ...extra });
}

/** Whether the browser can offer passkeys in a field's autofill list */
export const autofillSupported = () => browserSupportsWebAuthnAutofill();

/** Stops a sign-in attempt, the browser's prompt included (the screen closed) */
export function cancelPasskeyRequest() {
  latestAttempt++;
  WebAuthnAbortService.cancelCeremony();
}

/**
 * Starts "Sign in with another device" (OtherDeviceSignIn.jsx), in place of
 * whatever the sign-in form had pending. In the same queue, since the server
 * keeps it in the session as well.
 */
export function startDeviceSignIn() {
  cancelPasskeyRequest();
  return post(latestAttempt, "device-sign-in/start");
}

/**
 * After removing a passkey: tells the browser which of the user's passkeys
 * still work, so a password manager that supports it hides the removed one.
 * Best effort: most browsers don't support it yet, and nothing depends on it.
 * @param {{ rpID: string, userHandle: string, credentialIDs: string[] }} accepted
 */
export function signalAcceptedPasskeys({ rpID, userHandle, credentialIDs }) {
  if (!userHandle) return;
  sendSignal({
    signalName: "allAcceptedCredentials",
    rpID,
    userID: userHandle,
    allAcceptedCredentialIDs: credentialIDs,
  }).catch(() => {});
}

/**
 * Makes a passkey: `${path}/options` with `body`, the browser's prompt, then
 * `${path}/verify` with the browser's answer (plus `extra`). Resolves to the
 * verify answer. Paths: "register/passkey" (the first account, body
 * `{ email }`), "link/passkey" (body `{ token }`), "passkeys" (signed in).
 */
export async function createPasskey(path, body, extra) {
  const attempt = ++latestAttempt;
  const optionsJSON = await post(attempt, `${path}/options`, body);
  const credential = await startRegistration({ optionsJSON });
  return post(attempt, `${path}/verify`, { ...credential, ...extra });
}
