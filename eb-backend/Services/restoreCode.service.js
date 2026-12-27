// The way in after a restore at another address (docs/features/device-backups.md,
// "Another address"): passkeys only work at the address they were made at, so
// after a budget moves nobody could sign in. Whoever starts a restore has the
// file and its passphrase, so the answer to their request carries a random
// code, and with it they pick their name and get a reset link for a new
// passkey (the /api/restored routes in Routes/Auth.route.js).
//
// Only the code's SHA-256 is kept, in the status folder (STATUS_DIR): the
// database is replaced and the backend restarts in between. It works for an
// hour, and ends with the first passkey a reset link makes, or with a restore
// that failed.
const fs = require("fs/promises");
const path = require("path");
const { RESET_HOURS, newLinkToken, hashLinkToken } = require("../utils/linkToken");
const { parseRestoreCode } = require("../utils/restoreFiles");

const FILE = "restore-code.json";
const CODE_MS = RESET_HOURS * 60 * 60 * 1000;

const codePath = () => path.join(process.env.STATUS_DIR, FILE);

/** Makes the code of a restore that starts now; it replaces an earlier one */
async function newRestoreCode() {
  const code = newLinkToken();
  const saved = { hash: hashLinkToken(code), expires: new Date(Date.now() + CODE_MS).toISOString() };
  await fs.writeFile(codePath(), JSON.stringify(saved), { mode: 0o600 });
  return code;
}

/** Whether `code` is the last restore's, and still works */
async function restoreCodeWorks(code) {
  if (!process.env.STATUS_DIR || typeof code !== "string") return false;
  const saved = parseRestoreCode(await fs.readFile(codePath(), "utf8").catch(() => ""));
  return saved !== null && Date.now() < Date.parse(saved.expires) && hashLinkToken(code) === saved.hash;
}

async function endRestoreCode() {
  if (process.env.STATUS_DIR) await fs.rm(codePath(), { force: true });
}

module.exports = { CODE_MS, newRestoreCode, restoreCodeWorks, endRestoreCode };
