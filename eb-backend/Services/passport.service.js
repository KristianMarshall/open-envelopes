// Passport only keeps the signed-in user in the session (the passkey routes
// call req.login). Each request reads the user back from the database, so a
// removed user's session stops working on its next request.
const passport = require("passport");
const { querySql } = require("../db/db");

function initPassport() {
  passport.serializeUser((user, done) => {
    process.nextTick(() => done(null, { id: user.userID, email: user.userEmail }));
  });

  passport.deserializeUser((sessionUser, done) => {
    querySql("SELECT userID, userEmail FROM user WHERE userID = ?;", [sessionUser?.id])
      .then(([user]) => done(null, user ?? false))
      .catch(done);
  });
}

module.exports = { initPassport };
