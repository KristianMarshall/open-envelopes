// The passkeys (table publicKeyCredential) the sign-in and registration
// routes read and write. Plain querySql, no table* helpers: no SSE event
// carries a passkey. Every function takes an optional transactionWrapper
// connection as its last argument.
const { querySql } = require("../db");

/** The passkey with this credential ID, or undefined */
async function findPasskey(credentialID, connection) {
  const [passkey] = await querySql(
    "SELECT * FROM publicKeyCredential WHERE externalID = ?;",
    [credentialID],
    connection,
  );
  return passkey;
}

/** A user's passkeys, oldest first: `{ publicKeyCredentialID, externalID, userHandle, transports }` */
function userPasskeys(userID, connection) {
  return querySql(
    `SELECT publicKeyCredentialID, externalID, userHandle, transports
     FROM publicKeyCredential WHERE userID = ? ORDER BY publicKeyCredentialID;`,
    [userID],
    connection,
  );
}

/**
 * Saves a verified new passkey for a user and returns its row ID.
 * @param {{ credentialID: string, publicKey: Buffer, counter: number, transports: string[] }} passkey
 * @param {Buffer} userHandle - The WebAuthn user ID the passkey was made for
 */
async function insertPasskey(userID, passkey, userHandle, connection) {
  const result = await querySql(
    `INSERT INTO publicKeyCredential
     (userID, externalID, userHandle, webAuthnPublicKey, signatureCounter, transports)
     VALUES (?, ?, ?, ?, ?, ?);`,
    [
      userID,
      passkey.credentialID,
      userHandle,
      passkey.publicKey,
      passkey.counter,
      JSON.stringify(passkey.transports || []),
    ],
    connection,
  );
  return result.insertId;
}

/** After a sign-in: the new signature counter and the time */
function recordSignIn(publicKeyCredentialID, counter) {
  return querySql(
    `UPDATE publicKeyCredential
     SET signatureCounter = ?, credentialLastUsed = NOW()
     WHERE publicKeyCredentialID = ?;`,
    [counter, publicKeyCredentialID],
  );
}

module.exports = { findPasskey, userPasskeys, insertPasskey, recordSignIn };
