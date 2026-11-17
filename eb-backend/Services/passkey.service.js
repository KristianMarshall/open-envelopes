const crypto = require("crypto");
const {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} = require("@simplewebauthn/server");
const { querySql, getPoolConnection } = require("../db/db");
const ApiError = require("../utils/ApiError");
const { asyncHandler } = require("../Middleware");

const allowedOrigins = process.env.CORS_ORIGIN.split(",").map((origin) =>
  origin.trim()
);
const rpID = process.env.WEBAUTHN_RP_ID || new URL(allowedOrigins[0]).hostname;
const rpName = process.env.WEBAUTHN_RP_NAME || "Envelope Budget";

function decodeTransports(value) {
  if (!value) return undefined;
  if (Array.isArray(value)) return value;

  try {
    return JSON.parse(Buffer.isBuffer(value) ? value.toString() : value);
  } catch (_error) {
    return undefined;
  }
}

function authenticateSession(req, user) {
  return new Promise((resolve, reject) => {
    req.login(user, (error) => (error ? reject(error) : resolve()));
  });
}

class PasskeyService {
  /** Registration is open only while no user exists */
  isRegistrationOpen = async () => {
    const userCount = await querySql("SELECT COUNT(*) AS count FROM user;");
    return Number(userCount[0].count) === 0;
  };

  registrationOpen = asyncHandler(async (req, res) => {
    res.json({ open: await this.isRegistrationOpen() });
  });

  registrationOptions = asyncHandler(async (req, res) => {
    let userID = null;
    let userEmail = String(req.body?.email || "").trim();
    let userHandle = crypto.randomBytes(32);
    let excludeCredentials = [];

    if (req.isAuthenticated()) {
      userID = req.user.userID;
      const users = await querySql(
        "SELECT userEmail FROM user WHERE userID = ?;",
        [userID]
      );
      if (users.length === 0) throw new ApiError(404, "User not found");
      userEmail = users[0].userEmail;

      const credentials = await querySql(
        "SELECT externalID, userHandle FROM publicKeyCredential WHERE userID = ? ORDER BY publicKeyCredentialID;",
        [userID]
      );
      if (credentials.length > 0 && credentials[0].userHandle) {
        userHandle = Buffer.from(credentials[0].userHandle);
      }

      const currentPasskeys = await querySql(
        "SELECT externalID, transports FROM publicKeyCredential WHERE userID = ? AND webAuthnPublicKey IS NOT NULL;",
        [userID]
      );
      excludeCredentials = currentPasskeys.map((credential) => ({
        id: credential.externalID,
        transports: decodeTransports(credential.transports),
      }));
    } else {
      if (!userEmail) throw new ApiError(400, "Email is required");

      const existingUsers = await querySql(
        "SELECT userID FROM user WHERE userEmail = ?;",
        [userEmail]
      );
      if (existingUsers.length > 0 || !(await this.isRegistrationOpen())) {
        throw new ApiError(401, "Sign in before registering another passkey");
      }
    }

    const options = await generateRegistrationOptions({
      rpName,
      rpID,
      userID: userHandle,
      userName: userEmail,
      userDisplayName: userEmail,
      attestationType: "none",
      excludeCredentials,
      authenticatorSelection: {
        residentKey: "required",
        userVerification: "preferred",
      },
    });

    req.session.pendingPasskeyRegistration = {
      challenge: options.challenge,
      userID,
      userEmail,
      userHandle: userHandle.toString("base64url"),
    };
    res.json(options);
  });

  verifyRegistration = asyncHandler(async (req, res) => {
    const pending = req.session.pendingPasskeyRegistration;
    delete req.session.pendingPasskeyRegistration;
    if (!pending) throw new ApiError(400, "Registration challenge expired");

    let verification;
    try {
      verification = await verifyRegistrationResponse({
        response: req.body,
        expectedChallenge: pending.challenge,
        expectedOrigin: allowedOrigins,
        expectedRPID: rpID,
        requireUserVerification: false,
      });
    } catch (error) {
      console.error("Passkey registration verification failed:", error);
      throw new ApiError(
        400,
        `Invalid passkey registration response: ${error.message}`
      );
    }

    if (!verification.verified || !verification.registrationInfo) {
      throw new ApiError(400, "Passkey registration could not be verified");
    }

    const { credential } = verification.registrationInfo;
    const credentialID = credential.id;
    const publicKey = Buffer.from(credential.publicKey);
    const transports = JSON.stringify(credential.transports || []);
    const userHandle = Buffer.from(pending.userHandle, "base64url");
    const connection = await getPoolConnection();
    let userID = pending.userID;

    await connection.beginTransaction();
    try {
      if (!userID) {
        const result = await querySql(
          "INSERT INTO user (userEmail) VALUES (?);",
          [pending.userEmail],
          connection
        );
        userID = result.insertId;
      }

      const existingCredentials = await querySql(
        "SELECT publicKeyCredentialID, userID FROM publicKeyCredential WHERE externalID = ?;",
        [credentialID],
        connection
      );

      if (
        existingCredentials.length > 0 &&
        Number(existingCredentials[0].userID) !== Number(userID)
      ) {
        throw new ApiError(409, "Passkey is already registered to another user");
      }

      if (existingCredentials.length > 0) {
        await querySql(
          "UPDATE publicKeyCredential SET userHandle = ?, webAuthnPublicKey = ?, signatureCounter = ?, transports = ? WHERE publicKeyCredentialID = ?;",
          [
            userHandle,
            publicKey,
            credential.counter,
            transports,
            existingCredentials[0].publicKeyCredentialID,
          ],
          connection
        );
      } else {
        await querySql(
          "INSERT INTO publicKeyCredential (userID, externalID, userHandle, webAuthnPublicKey, signatureCounter, transports) VALUES (?, ?, ?, ?, ?, ?);",
          [userID, credentialID, userHandle, publicKey, credential.counter, transports],
          connection
        );
      }

      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    if (!pending.userID) {
      await authenticateSession(req, {
        userID,
        userEmail: pending.userEmail,
      });
    }

    res.json({ success: true });
  });

  authenticationOptions = asyncHandler(async (req, res) => {
    const userEmail = String(req.body?.email || "").trim();
    const users = await querySql(
      "SELECT userID FROM user WHERE userEmail = ?;",
      [userEmail]
    );
    if (users.length === 0) return res.json({ legacy: true });

    const credentials = await querySql(
      "SELECT externalID, transports FROM publicKeyCredential WHERE userID = ? AND webAuthnPublicKey IS NOT NULL;",
      [users[0].userID]
    );
    if (credentials.length === 0) return res.json({ legacy: true });

    const options = await generateAuthenticationOptions({
      rpID,
      allowCredentials: credentials.map((credential) => ({
        id: credential.externalID,
        transports: decodeTransports(credential.transports),
      })),
      userVerification: "preferred",
    });

    req.session.pendingPasskeyAuthentication = {
      challenge: options.challenge,
      userID: users[0].userID,
    };
    res.json({ legacy: false, options });
  });

  verifyAuthentication = asyncHandler(async (req, res) => {
    const pending = req.session.pendingPasskeyAuthentication;
    delete req.session.pendingPasskeyAuthentication;
    if (!pending) throw new ApiError(400, "Authentication challenge expired");

    const credentials = await querySql(
      "SELECT * FROM publicKeyCredential WHERE externalID = ? AND userID = ? AND webAuthnPublicKey IS NOT NULL;",
      [req.body?.id, pending.userID]
    );
    if (credentials.length === 0) throw new ApiError(401, "Invalid passkey");

    const storedCredential = credentials[0];
    let verification;
    try {
      verification = await verifyAuthenticationResponse({
        response: req.body,
        expectedChallenge: pending.challenge,
        expectedOrigin: allowedOrigins,
        expectedRPID: rpID,
        credential: {
          id: storedCredential.externalID,
          publicKey: new Uint8Array(storedCredential.webAuthnPublicKey),
          counter: Number(storedCredential.signatureCounter),
          transports: decodeTransports(storedCredential.transports),
        },
        requireUserVerification: false,
      });
    } catch (_error) {
      throw new ApiError(401, "Passkey authentication failed");
    }

    if (!verification.verified) {
      throw new ApiError(401, "Passkey authentication failed");
    }

    await querySql(
      "UPDATE publicKeyCredential SET signatureCounter = ? WHERE publicKeyCredentialID = ?;",
      [
        verification.authenticationInfo.newCounter,
        storedCredential.publicKeyCredentialID,
      ]
    );

    const users = await querySql("SELECT * FROM user WHERE userID = ?;", [
      storedCredential.userID,
    ]);
    if (users.length === 0) throw new ApiError(401, "User not found");

    await authenticateSession(req, users[0]);
    res.json({ success: true });
  });
}

module.exports = PasskeyService;