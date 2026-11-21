// The passkeys (table publicKeyCredential): what sign-in and registration
// read and write, and Your passkeys in Settings > Users (Routes/Passkeys.route.js:
// list, rename, remove). Plain querySql, no table* helpers: no SSE event
// carries a passkey. Functions that take a connection take it last.
const ApiError = require("../../utils/ApiError");
const { pickColumns, text, nullable } = require("../../utils/pickColumns");
const { querySql, transactionWrapper } = require("../db");

/** The body of a rename (and of a new passkey's verify): `{ credentialName }` */
function passkeyFromBody(body) {
  const row = pickColumns(body, { credentialName: nullable(text(64)) });
  if (typeof row.credentialName === "string")
    row.credentialName = row.credentialName.trim() || null;
  return row;
}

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
 * Your passkeys, oldest first, as Settings shows them; `current` marks the
 * one this session signed in with.
 */
async function listOwnPasskeys(userID, currentPasskeyID) {
  const passkeys = await querySql(
    `SELECT publicKeyCredentialID AS passkeyID, credentialName AS name,
       createdAt AS created, credentialLastUsed AS lastUsed,
       credentialBackedUp AS backedUp
     FROM publicKeyCredential WHERE userID = ? ORDER BY publicKeyCredentialID;`,
    [userID],
  );
  return passkeys.map((passkey) => ({
    ...passkey,
    backedUp: Boolean(passkey.backedUp),
    current: passkey.passkeyID === currentPasskeyID,
  }));
}

/**
 * Saves a verified new passkey for a user and returns its row ID. Making it
 * counts as its first use (the user just unlocked it).
 * @param {{ credentialID: string, publicKey: Buffer, counter: number, transports: string[], backedUp: boolean }} passkey
 * @param {Buffer} userHandle - The WebAuthn user ID the passkey was made for
 * @param {string|null} [name]
 */
async function insertPasskey(userID, passkey, userHandle, connection, name = null) {
  const result = await querySql(
    `INSERT INTO publicKeyCredential
     (userID, externalID, userHandle, webAuthnPublicKey, signatureCounter, transports,
      credentialBackedUp, credentialName, credentialLastUsed)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW());`,
    [
      userID,
      passkey.credentialID,
      userHandle,
      passkey.publicKey,
      passkey.counter,
      JSON.stringify(passkey.transports || []),
      passkey.backedUp ? 1 : 0,
      name,
    ],
    connection,
  );
  return result.insertId;
}

/** After a sign-in: the new signature counter, whether it is synced now, and the time */
function recordSignIn(publicKeyCredentialID, { newCounter, credentialBackedUp }) {
  return querySql(
    `UPDATE publicKeyCredential
     SET signatureCounter = ?, credentialBackedUp = ?, credentialLastUsed = NOW()
     WHERE publicKeyCredentialID = ?;`,
    [newCounter, credentialBackedUp ? 1 : 0, publicKeyCredentialID],
  );
}

/** Renames one of your passkeys; 404 when it isn't yours */
async function renamePasskey(userID, passkeyID, { credentialName }) {
  const result = await querySql(
    "UPDATE publicKeyCredential SET credentialName = ? WHERE publicKeyCredentialID = ? AND userID = ?;",
    [credentialName ?? null, passkeyID, userID],
  );
  if (result.affectedRows === 0) throw new ApiError(404, "Passkey not found");
}

/**
 * Removes one of your passkeys, never the last (your passkeys are locked
 * first, so two tabs can't each remove one of the last two). Returns the
 * credential IDs left, for the browser's signal.
 */
async function deletePasskey(userID, passkeyID) {
  let left;
  await transactionWrapper(async (connection) => {
    const passkeys = await querySql(
      "SELECT publicKeyCredentialID, externalID FROM publicKeyCredential WHERE userID = ? FOR UPDATE;",
      [userID],
      connection,
    );
    if (!passkeys.some((passkey) => passkey.publicKeyCredentialID === passkeyID))
      throw new ApiError(404, "Passkey not found");
    if (passkeys.length === 1)
      throw new ApiError(400, "This is your only passkey. Add another one before removing it.");
    await querySql(
      "DELETE FROM publicKeyCredential WHERE publicKeyCredentialID = ?;",
      [passkeyID],
      connection,
    );
    left = passkeys
      .filter((passkey) => passkey.publicKeyCredentialID !== passkeyID)
      .map((passkey) => passkey.externalID);
  });
  return left;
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
  passkeyFromBody,
  findPasskey,
  userPasskeys,
  listOwnPasskeys,
  insertPasskey,
  recordSignIn,
  renamePasskey,
  deletePasskey,
  deleteOtherPasskeys,
};
