// The WebAuthn ceremonies, on @simplewebauthn/server: options for signing in
// and for a new passkey, the checks of the browser's answers, and the pending
// challenge each ceremony keeps in the session between its two requests.
// The routes (Auth.route.js, Passkeys.route.js) decide who may do what.
const crypto = require("crypto");
const {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} = require("@simplewebauthn/server");
const ApiError = require("../utils/ApiError");

const allowedOrigins = process.env.CORS_ORIGIN.split(",").map((origin) =>
  origin.trim()
);
const rpID = process.env.WEBAUTHN_RP_ID || new URL(allowedOrigins[0]).hostname;
const rpName = process.env.WEBAUTHN_RP_NAME || "Open Envelopes";

// A ceremony's second request must come within this long of its first
const PENDING_MS = 5 * 60 * 1000;

// One answer for every failed sign-in, so it tells nothing about why
const notRecognised = () => new ApiError(401, "Passkey not recognised");

function decodeTransports(value) {
  if (!value) return undefined;
  if (Array.isArray(value)) return value;

  try {
    return JSON.parse(Buffer.isBuffer(value) ? value.toString() : value);
  } catch (_error) {
    return undefined;
  }
}

const descriptors = (passkeys) =>
  passkeys.map((passkey) => ({
    id: passkey.externalID,
    transports: decodeTransports(passkey.transports),
  }));

/** Keeps a ceremony's state in the session until its second request */
function startPending(req, key, state) {
  req.session[key] = { ...state, time: Date.now() };
}

/** Takes (and removes) a ceremony's state; 400 when there is none or it is too old */
function takePending(req, key) {
  const pending = req.session[key];
  delete req.session[key];
  if (!pending || !(Date.now() - pending.time <= PENDING_MS))
    throw new ApiError(400, "The passkey request expired. Try again.");
  return pending;
}

/**
 * Options to sign in. With no passkeys listed the browser offers every
 * passkey it has for this site (they are all discoverable).
 * @param {Array} passkeys - Rows with `externalID` and `transports`, or []
 * @param {"preferred"|"required"} [userVerification] - "required" insists on
 *   the fingerprint, face or screen lock, not only on having the device
 */
function signInOptions(passkeys, userVerification = "preferred") {
  return generateAuthenticationOptions({
    rpID,
    allowCredentials: descriptors(passkeys),
    userVerification,
  });
}

/**
 * Checks a sign-in answer against the stored passkey (from findPasskey) and
 * the pending state: the passkey belongs to the user the email path asked
 * for, if it named one; a returned user handle is the passkey's own (it may
 * be left out only when the request listed passkeys); then the signature,
 * counter, origin, RP ID and, when the pending state has
 * `requireUserVerification`, the fingerprint or screen lock. Returns `{ newCounter, credentialBackedUp }`,
 * or throws 401.
 */
async function checkSignIn(response, passkey, pending) {
  if (!passkey) throw notRecognised();
  if (pending.userID && Number(passkey.userID) !== Number(pending.userID))
    throw notRecognised();

  const userHandle = response?.response?.userHandle;
  if (userHandle) {
    if (
      typeof userHandle !== "string" ||
      !passkey.userHandle ||
      !Buffer.from(userHandle, "base64url").equals(Buffer.from(passkey.userHandle))
    )
      throw notRecognised();
  } else if (!pending.userID) throw notRecognised();

  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: pending.challenge,
      expectedOrigin: allowedOrigins,
      expectedRPID: rpID,
      credential: {
        id: passkey.externalID,
        publicKey: new Uint8Array(passkey.webAuthnPublicKey),
        counter: Number(passkey.signatureCounter),
        transports: decodeTransports(passkey.transports),
      },
      requireUserVerification: pending.requireUserVerification === true,
    });
  } catch (_error) {
    throw notRecognised();
  }
  if (!verification.verified) throw notRecognised();
  return verification.authenticationInfo;
}

/**
 * Options to make a passkey.
 * @param {string} userName - Shown by the password manager (email or username)
 * @param {Buffer} [userHandle] - The user's WebAuthn user ID; a new user gets a random one
 * @param {Array} [passkeys] - The user's passkeys, which the device mustn't duplicate
 * @returns {Promise<{ options: Object, userHandle: Buffer }>}
 */
async function newPasskeyOptions(userName, userHandle = crypto.randomBytes(32), passkeys = []) {
  const options = await generateRegistrationOptions({
    rpName,
    rpID,
    userID: userHandle,
    userName,
    userDisplayName: userName,
    attestationType: "none",
    excludeCredentials: descriptors(passkeys),
    authenticatorSelection: {
      residentKey: "required",
      userVerification: "preferred",
    },
  });
  return { options, userHandle };
}

/**
 * Checks the browser's answer for a new passkey against the pending challenge.
 * @returns {Promise<{ credentialID: string, publicKey: Buffer, counter: number, transports: string[], backedUp: boolean }>}
 */
async function checkNewPasskey(response, pending) {
  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: pending.challenge,
      expectedOrigin: allowedOrigins,
      expectedRPID: rpID,
      requireUserVerification: false,
    });
  } catch (error) {
    throw new ApiError(400, `Invalid passkey registration response: ${error.message}`);
  }
  if (!verification.verified || !verification.registrationInfo)
    throw new ApiError(400, "Passkey registration could not be verified");

  const { credential, credentialBackedUp } = verification.registrationInfo;
  return {
    credentialID: credential.id,
    publicKey: Buffer.from(credential.publicKey),
    counter: credential.counter,
    transports: credential.transports || [],
    backedUp: credentialBackedUp,
  };
}

/**
 * Signs the browser in as `user` (a new session ID: passport regenerates it)
 * and notes the passkey it used, so removing that passkey can end the session.
 * @param {Object} [device] - For a device signed in with another one
 *   (Services/deviceSignIn.service.js): what Settings > Users shows of it, and
 *   `until`, when "just this once" ends
 */
function signInSession(req, user, publicKeyCredentialID, device) {
  return new Promise((resolve, reject) => {
    req.login(user, (error) => {
      if (error) return reject(error);
      req.session.passkeyID = publicKeyCredentialID;
      if (device) req.session.device = device;
      if (device?.until) req.session.cookie.maxAge = device.until - Date.now();
      resolve();
    });
  });
}

module.exports = {
  rpID,
  startPending,
  takePending,
  signInOptions,
  checkSignIn,
  newPasskeyOptions,
  checkNewPasskey,
  signInSession,
};
