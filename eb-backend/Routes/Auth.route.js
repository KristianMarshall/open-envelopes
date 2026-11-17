const express = require("express");
const router = express.Router();
const AuthService = require("../Services/auth.service.js");
const auth = new AuthService();
const PasskeyService = require("../Services/passkey.service");
const passkeys = new PasskeyService();

const PassportService = require("../Services/passport.service");
const SessionChallengeStore =
  require("passport-fido2-webauthn").SessionChallengeStore;

const passportService = new PassportService();
const store = new SessionChallengeStore();

passportService.init(store);

router.post(
  "/api/login/public-key",
  auth.passportCheck(),
  auth.admitUser,
  auth.denyUser
);
router.post("/api/login/public-key/challenge", auth.getChallengeFrom(store));
router.post("/api/login/passkey/options", passkeys.authenticationOptions);
router.post("/api/login/passkey/verify", passkeys.verifyAuthentication);
router.get("/api/register/open", passkeys.registrationOpen);
router.post("/api/register/passkey/options", passkeys.registrationOptions);
router.post("/api/register/passkey/verify", passkeys.verifyRegistration);

router.post("/api/logout", auth.logout);

module.exports = router;
