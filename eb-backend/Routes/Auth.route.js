const express = require("express");
const router = express.Router();
const AuthService = require("../Services/auth.service.js");
const auth = new AuthService();

const PassportService = require("../Services/passport.service");
const SessionChallengeStore =
  require("passport-fido2-webauthn").SessionChallengeStore;

const passportService = new PassportService();
const store = new SessionChallengeStore();

passportService.init(store);

router.post("/register/public-key/challenge", auth.createChallengeFrom(store));

router.post(
  "/login/public-key",
  auth.passportCheck(),
  auth.admitUser,
  auth.denyUser
);

router.post("/logout", auth.logout);

module.exports = router;
