// Encryption of the backups that leave the server (docs/features/device-backups.md):
// Download in Settings > Backups and, later, the copies on the household's
// devices. The household's passphrase becomes a key with PBKDF2-SHA256 (Node
// and the browser's Web Crypto both have it); the server keeps the salt and
// the key in appSettings, never the passphrase. A file is
//
//   "EBBACKUP1" | salt (16 bytes) | IV (12) | the .sql.gz, AES-256-GCM | tag (16)
//
// so the salt in its header says which passphrase made it, and a wrong
// passphrase or a damaged file fails the tag check. Backups are a few MB, so
// it all happens in memory. Used by Routes/Backups.route.js and
// scripts/decryptBackup.js; unit tests in test/backupCrypto.test.js.
const crypto = require("crypto");
const { promisify } = require("util");

const pbkdf2 = promisify(crypto.pbkdf2);

const MAGIC = Buffer.from("EBBACKUP1");
const ROUNDS = 600_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const HEADER_BYTES = MAGIC.length + SALT_BYTES + IV_BYTES;

const MIN_PASSPHRASE = 12;
const MAX_PASSPHRASE = 200;

/** Why a passphrase can't be used, or null when it can */
function passphraseProblem(passphrase) {
  if (typeof passphrase !== "string") return "The passphrase must be text.";
  if (passphrase.length < MIN_PASSPHRASE) return `The passphrase needs at least ${MIN_PASSPHRASE} characters.`;
  if (passphrase.length > MAX_PASSPHRASE) return `The passphrase can have at most ${MAX_PASSPHRASE} characters.`;
  return null;
}

/** The 32-byte key for a passphrase and salt (about half a second, off the event loop) */
const deriveKey = (passphrase, salt) => pbkdf2(passphrase.normalize("NFC"), salt, ROUNDS, 32, "sha256");

/** A new salt and its key for a passphrase: { salt, key } */
async function newKey(passphrase) {
  const salt = crypto.randomBytes(SALT_BYTES);
  return { salt, key: await deriveKey(passphrase, salt) };
}

/** The encrypted file for a backup's bytes */
function encryptBackup(plain, { salt, key }) {
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([MAGIC, salt, iv, body, cipher.getAuthTag()]);
}

/** The salt in an encrypted file's header; throws for a file that isn't one */
function backupSalt(file) {
  if (file.length < HEADER_BYTES + TAG_BYTES || !file.subarray(0, MAGIC.length).equals(MAGIC))
    throw new Error("This isn't an encrypted backup of this app.");
  return file.subarray(MAGIC.length, MAGIC.length + SALT_BYTES);
}

/** A backup's bytes from an encrypted file and its key; throws for a wrong key or a damaged file */
function decryptWithKey(file, key) {
  backupSalt(file);
  const iv = file.subarray(MAGIC.length + SALT_BYTES, HEADER_BYTES);
  const body = file.subarray(HEADER_BYTES, file.length - TAG_BYTES);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(file.subarray(file.length - TAG_BYTES));
  try {
    return Buffer.concat([decipher.update(body), decipher.final()]);
  } catch {
    throw new Error("Wrong passphrase, or the file is damaged.");
  }
}

/** A backup's bytes from an encrypted file and the passphrase it was made with */
async function decryptBackup(file, passphrase) {
  return decryptWithKey(file, await deriveKey(passphrase, backupSalt(file)));
}

module.exports = {
  ROUNDS,
  passphraseProblem,
  deriveKey,
  newKey,
  encryptBackup,
  backupSalt,
  decryptWithKey,
  decryptBackup,
};
