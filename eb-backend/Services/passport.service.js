const passport = require("passport");
const WebAuthnStrategy = require("passport-fido2-webauthn");
const { querySql, getPoolConnection } = require("../db/db");

class PassportService {
  init(store) {
    // 1. configure passport to use WebAuthn Strategy
    passport.use(this.useWebauthnStrategy(store));
    // 2. passport serialize user
    passport.serializeUser(this.serializeUserFn);
    // 3. passport deserialize user
    passport.deserializeUser(this.deserializeUserFn);
  }

  useWebauthnStrategy(store) {
    return new WebAuthnStrategy({ store: store }, this.verify, this.register);
  }

  serializeUserFn(user, done) {
    process.nextTick(() => {
      done(null, { id: user.userID, email: user.userEmail });
    });
  }

  deserializeUserFn(user, done) {
    process.nextTick(() => {
      return done(null, { userID: user.id, userEmail: user.email });
    });
  }

  // Verify callback
  async verify(id, userHandle, done) {
    // Find PublicKeyCredentials for current user
    const currentCredentials = await querySql(
      "SELECT * FROM publicKeyCredential WHERE externalID = ?;",
      [id]
    );

    if (currentCredentials.length === 0)
      return done(null, false, { message: "Invalid key. " });

    const currentUser = await querySql("SELECT * FROM user WHERE userID = ?;", [
      currentCredentials[0].userID,
    ]);

    if (currentUser.length === 0)
      return done(null, false, { message: "User not found. " });

    // Compare user record's handle to the handle we pass in
    if (Buffer.compare(currentUser[0].userHandle, userHandle) != 0)
      return done(null, false, { message: "Handles do not match. " });

    // execute done callback function here
    return done(null, currentCredentials[0], currentCredentials[0].publicKey);
  }

  // Register callback
  async register(user, id, publicKey, done) {
    const connection = await getPoolConnection();
    await connection.beginTransaction();
    try {
      let result = {};
      try {
        // Create new user using email and handle
        result = await querySql(
          "INSERT INTO user (userEmail, userHandle) VALUES (?, ?);",
          [user.name, user.id],
          connection
        );
      } catch (error) {
        // If user already exists, get the user's ID
        if (error.code === "ER_DUP_ENTRY") {
          const existingResult = await querySql(
            "SELECT userID, userHandle FROM user WHERE userEmail = ?;",
            [user.name],
            connection
          );
          if (existingResult.length > 0) {
            result.insertId = existingResult[0].userID;
            user.id = existingResult[0].userHandle;
          } else throw error;
        } else throw error;
      }

      if (!(result.insertId >= 0)) {
        return done(null, false, { message: "Could not create user. " });
      }

      // Create new public key credentials from user.id, the passed-in id,
      // and the passed-in publicKey
      result = await querySql(
        "INSERT INTO publicKeyCredential (userID, externalID, publicKey) VALUES (?, ?, ?);",
        [result.insertId, id, publicKey],
        connection
      );

      if (!(result.insertId >= 0))
        return done(null, false, { message: "Could not create public key. " });

      // If all goes well, we commit the changes from this transaction
      await connection.commit();

      // Once complete, invoke done() callback with new user record
      return done(null, {
        userID: result.insertId,
        userEmail: user.name,
        userHandle: user.id,
      });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      await connection.release();
    }
  }
}

module.exports = PassportService;
