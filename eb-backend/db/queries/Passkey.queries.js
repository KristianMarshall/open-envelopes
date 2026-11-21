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
 * Saves a verified new passkey for a user and returns its row ID. Making it
 * counts as its first use (the user just unlocked it).
 * @param {{ credentialID: string, publicKey: Buffer, counter: number, transports: string[] }} passkey
 * @param {Buffer} userHandle - The WebAuthn user ID the passkey was made for
 */
async function insertPasskey(userID, passkey, userHandle, connection) {
  const result = await querySql(
    `INSERT INTO publicKeyCredential
     (userID, externalID, userHandle, webAuthnPublicKey, signatureCounter, transports,
      credentialLastUsed)
     VALUES (?, ?, ?, ?, ?, ?, NOW());`,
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

/** A reset link's last step: every passkey of the user but the new one goes */
function deleteOtherPasskeys(userID, keepID, connection) {
  return querySql(
    "DELETE FROM publicKeyCredential WHERE userID = ? AND publicKeyCredentialID <> ?;",
    [userID, keepID],
    connection,
  );
}

module.exports = {
  findPasskey,
  userPasskeys,
  insertPasskey,
  recordSignIn,
  deleteOtherPasskeys,
};
