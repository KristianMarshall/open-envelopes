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

router.post(
  "/api/login/public-key",
  auth.passportCheck(),
  auth.admitUser,
  auth.denyUser
);
router.post("/api/login/public-key/challenge", auth.getChallengeFrom(store));

router.get("/api/logout", auth.logout);

router.post(
  "/api/register/public-key/challenge",
  (req, res, next) => {
    req.isAuthenticated() ? next() : res.status(401).send("Unauthorized");
  },
  auth.createChallengeFrom(store)
);

module.exports = router;
