const base64url = require("base64url");
const uuid = require("uuid").v4;
const passport = require("passport");
const { querySql } = require("../db/db");

class AuthService {
  passportCheck() {
    return passport.authenticate("webauthn", {
      failureMessage: true,
      failWithError: true,
    });
  }

  createChallengeFrom(store) {
    return async (req, res, next) => {
      if (!req.body.email) {
        const result = await querySql("SELECT * FROM user WHERE userID = ?", [
          req.user.userID,
        ]);
        if (result.length === 0) {
          return next(new Error("User not found"));
        }
        req.body.email = result[0].userEmail;
      }

      const user = {
        id: uuid({}, Buffer.alloc(16)),
        name: req.body.email,
      };

      store.challenge(req, { user: user }, (err, challenge) => {
        if (err) return next(err);

        user.id = base64url.encode(user.id);

        res.json({
          user: user,
          challenge: base64url.encode(challenge),
        });
      });
    };
  }

  getChallengeFrom(store) {
    return (req, res, next) => {
      store.challenge(req, (err, challenge) => {
        if (err) return next(err);
        res.json({ challenge: base64url.encode(challenge) });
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
