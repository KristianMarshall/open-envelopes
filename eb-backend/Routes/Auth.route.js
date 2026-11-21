// The public routes of signing in (mounted before the /api gate): passkey
// sign-in, the first account's registration (only while no user exists) and
// logging out. Each ceremony is two requests, options then verify, with its
// challenge kept in the session in between (Services/passkey.service.js).
const express = require("express");
const router = express.Router();
const { asyncHandler, authRateLimiter } = require("../Middleware");
const ApiError = require("../utils/ApiError");
const { text } = require("../utils/pickColumns");
const { transactionWrapper } = require("../db/db");
const { userTable, passkeyTable } = require("../db/queries");
const passkeys = require("../Services/passkey.service");

require("../Services/passport.service").initPassport();

const SIGN_IN = "pendingPasskeyAuthentication";
const REGISTRATION = "pendingPasskeyRegistration";

router.use(["/api/login/passkey", "/api/register/passkey"], authRateLimiter);

/** The email or username a form sent: trimmed text; 400 when empty */
function userEmailFrom(body) {
  const email = text(255)(body?.email ?? "", "email").trim();
  if (!email) throw new ApiError(400, "Email or username is required");
  return email;
}

// Without an email the browser offers every passkey it has for this site.
// With one, only that user's (an unknown email gets the same as none).
router.post(
  "/api/login/passkey/options",
  asyncHandler(async (req, res) => {
    let userID = null;
    let userPasskeys = [];
    if (req.body?.email) {
      const user = await userTable.findUserByEmail(userEmailFrom(req.body));
      if (user) {
        userID = user.userID;
        userPasskeys = await passkeyTable.userPasskeys(userID);
      }
    }
    const options = await passkeys.signInOptions(userPasskeys);
    passkeys.startPending(req, SIGN_IN, { challenge: options.challenge, userID });
    res.json(options);
  }),
);

router.post(
  "/api/login/passkey/verify",
  asyncHandler(async (req, res) => {
    const pending = passkeys.takePending(req, SIGN_IN);
    const credentialID = req.body?.id;
    if (typeof credentialID !== "string" || credentialID.length > 255)
      throw new ApiError(400, "Invalid passkey response");

    const passkey = await passkeyTable.findPasskey(credentialID);
    const counter = await passkeys.checkSignIn(req.body, passkey, pending);
    await passkeyTable.recordSignIn(passkey.publicKeyCredentialID, counter);

    const [user] = await userTable.getUser(passkey.userID);
    await passkeys.signInSession(req, user, passkey.publicKeyCredentialID);
    res.json({ success: true, userEmail: user.userEmail });
  }),
);

router.get(
  "/api/register/open",
  asyncHandler(async (req, res) => {
    res.json({ open: await userTable.isRegistrationOpen() });
  }),
);

// Registration of the first account; afterwards people join by invite link
router.post(
  "/api/register/passkey/options",
  asyncHandler(async (req, res) => {
    if (!(await userTable.isRegistrationOpen()))
      throw new ApiError(401, "Registration is closed. Ask for an invite link.");
    const userEmail = userEmailFrom(req.body);
    const { options, userHandle } = await passkeys.newPasskeyOptions(userEmail);
    passkeys.startPending(req, REGISTRATION, {
      challenge: options.challenge,
      userEmail,
      userHandle: userHandle.toString("base64url"),
    });
    res.json(options);
  }),
);

router.post(
  "/api/register/passkey/verify",
  asyncHandler(async (req, res) => {
    const pending = passkeys.takePending(req, REGISTRATION);
    const passkey = await passkeys.checkNewPasskey(req.body, pending);

    let user;
    let passkeyID;
    await transactionWrapper(async (connection) => {
      // Locks the (empty) table, so two first registrations can't both pass
      if (!(await userTable.isRegistrationOpen(connection, { lock: true })))
        throw new ApiError(401, "Registration is closed. Ask for an invite link.");
      user = await userTable.insertUser(pending.userEmail, connection);
      passkeyID = await passkeyTable.insertPasskey(
        user.userID,
        passkey,
        Buffer.from(pending.userHandle, "base64url"),
        connection,
      );
    });

    await passkeys.signInSession(req, user, passkeyID);
    res.json({ success: true, userEmail: user.userEmail });
  }),
);

router.post("/api/logout", (req, res, next) => {
  req.logout((error) => {
    if (error) return next(error);
    res.json({ ok: true, destination: "/login" });
  });
});

module.exports = router;
