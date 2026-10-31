const base64url = require("base64url");
const crypto = require("crypto");

const passport = require("passport");
const { querySql } = require("../db/db");

class AuthService {
  passportCheck() {
    return passport.authenticate("webauthn", {
      failureMessage: true,
      failWithError: true,
    });
  }

  getChallengeFrom(store) {
    return (req, res, next) => {
      store.challenge(req, async (err, challenge) => {
        if (err) return next(err);
        let publicKeys = await querySql(
          "SELECT userEmail, externalID FROM publicKeyCredential pKC JOIN user u ON u.userID = pKC.userID WHERE userEmail = ?",
          [req.body?.email]
        );

        if (publicKeys.length === 0) {
          let numKeys = Math.floor(Math.random() * 5) + 1;

          for (let i = 0; i < numKeys; i++) {
            const buffer = crypto.randomBytes(32);
            const encodedString = base64url(buffer);
            publicKeys.push({ externalID: encodedString });
          }
        }

        res.json({
          challenge: base64url.encode(challenge),
          allowedCredentials: publicKeys.map((pk) => pk.externalID),
        });
      });
    };
  }

  admitUser(req, res, _next) {
    res.json({
      success: true,
      destination: "/",
      message: "User authenticated",
    });
  }

  denyUser(err, req, res, next) {
    const cxx = Math.floor(err.status / 100);

    if (cxx != 4) return next(err);

    res.json({ ok: false, destination: "/login" });
  }

  logout(req, res, next) {
    req.logout((err) => {
      if (err) return next(err);
      res.json({ ok: true, destination: "/login" });
    });
  }
}

module.exports = AuthService;
