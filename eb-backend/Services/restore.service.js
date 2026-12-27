// Restoring a backup from the app (docs/features/device-backups.md, phase 3).
// The backend can't replace the database it is using, and has no MariaDB
// client; the backup container has both and the status folder. So a restore
// is a hand-over through that folder (STATUS_DIR):
//
//   1. the backend checks the file (decrypted, a gzip that starts like a
//      dump), writes it as restore/incoming.sql.gz and then
//      restore-request.json ({ time, by }), and from then answers every
//      request but the status 503 (restoreGate);
//   2. backup.sh, which looks every 10 seconds, makes a before-restore backup,
//      restores the file (putting the before-restore one back on a failure)
//      and writes restore.json ({ time, request, result, error });
//   3. the backend sees the answer to its request: restored, it exits, and
//      Docker starts it again (restart: unless-stopped), so the migrations
//      bring an older backup up to date; failed, it opens again.
//
// With no answer in 15 minutes (no backup container) it removes the request
// and opens again. GET /api/restore-status (public: the restore signs everyone
// out) says where it is. Whoever asked also gets a one-time code, in case the
// backup comes from another address (Services/restoreCode.service.js).
const fs = require("fs/promises");
const path = require("path");
const zlib = require("zlib");
const ApiError = require("../utils/ApiError");
const { decryptBackup } = require("../utils/backupCrypto");
const { newRestoreCode, endRestoreCode } = require("./restoreCode.service");
const { isDumpHead, parseRestoreResult, parseRestoreRequest } = require("../utils/restoreFiles");

const INCOMING = path.join("restore", "incoming.sql.gz");
const REQUEST = "restore-request.json";
const RESULT = "restore.json";
const CHECK_EVERY_MS = 2000;
const WAIT_LIMIT_MS = 15 * 60 * 1000;
// After a restore the new backend says so for a while, for the page waiting on it
const RESTORED_SHOWN_MS = 10 * 60 * 1000;
const MAX_BACKUP_BYTES = 200 * 1024 * 1024;

// { request } (the request's time) while a restore runs
let pending = null;
// { state: "restored" | "failed", time } of the last one
let finished = null;

const statusPath = (name) => path.join(process.env.STATUS_DIR, name);

async function readFile(name) {
  try {
    return await fs.readFile(statusPath(name), "utf8");
  } catch {
    return null;
  }
}

/** The backup container's last answer (restore.json), or null */
async function lastRestore() {
  if (!process.env.STATUS_DIR) return null;
  const text = await readFile(RESULT);
  return text && parseRestoreResult(text);
}

// Writes through a temporary name, so the backup container never reads half a file
async function writeStatusFile(name, data) {
  const target = statusPath(name);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(`${target}.tmp`, data, { mode: 0o600 });
  await fs.rename(`${target}.tmp`, target);
}

async function removeRequest() {
  await Promise.all([REQUEST, INCOMING].map((name) => fs.rm(statusPath(name), { force: true })));
}

function finish(state, message) {
  pending = null;
  finished = { state, time: new Date().toISOString() };
  console.log(message);
}

function watch() {
  const timer = setInterval(async () => {
    const result = await lastRestore();
    if (result?.request === pending.request) {
      clearInterval(timer);
      if (result.result === "restored") {
        finish("restored", "The backup was restored; restarting to update its data.");
        // Docker starts the backend again, and the migrations run (the image
        // runs node, not nodemon, which would wait; in development with
        // `yarn start`, type rs)
        setTimeout(() => process.exit(0), 500);
      } else {
        await endRestoreCode();
        finish("failed", `The restore failed: ${result.error}`);
      }
    } else if (Date.now() - Date.parse(pending.request) > WAIT_LIMIT_MS) {
      clearInterval(timer);
      await removeRequest();
      await endRestoreCode();
      finish("failed", "The backup service didn't answer the restore request; it was cancelled.");
    }
  }, CHECK_EVERY_MS);
}

/**
 * At start: a request still waiting (the backend restarted while the backup
 * container worked) closes the API again; a restore that just finished is
 * reported to the page waiting on it.
 */
async function initRestore() {
  if (!process.env.STATUS_DIR) return;
  const request = parseRestoreRequest((await readFile(REQUEST)) ?? "");
  const result = await lastRestore();
  if (request && result?.request !== request.time) {
    pending = { request: request.time };
    watch();
  } else if (result && Date.now() - Date.parse(result.time) < RESTORED_SHOWN_MS) {
    finished = { state: result.result, time: result.time };
  }
}

/** { state: "idle" | "restoring" | "restored" | "failed" } */
const restoreStatus = () => ({ state: pending ? "restoring" : (finished?.state ?? "idle") });

// While a restore runs, nothing but its status (and the health check, mounted
// before this) reaches the routes: the database is being replaced
function restoreGate(req, res, next) {
  if (!pending || req.path === "/api/restore-status") return next();
  res.status(503).json({ error: "A backup is being restored. The budget is back in a minute or two." });
}

/** The first bytes of a gzip file's content, without unpacking all of it */
function gzipHead(file, bytes = 4096) {
  return new Promise((resolve, reject) => {
    const gunzip = zlib.createGunzip();
    let head = Buffer.alloc(0);
    gunzip.on("data", (chunk) => {
      head = Buffer.concat([head, chunk]);
      if (head.length >= bytes) {
        gunzip.destroy();
        resolve(head);
      }
    });
    gunzip.on("end", () => resolve(head));
    gunzip.on("error", reject);
    gunzip.end(file);
  });
}

/**
 * Hands a backup's plain .sql.gz to the backup container; `by` names who asked.
 * Returns their code for a new passkey (restoreCode.service.js).
 */
async function requestRestore(plain, by) {
  if (!process.env.STATUS_DIR)
    throw new ApiError(400, "Restoring from the app needs the backup service; see the README's \"Restore a backup\".");
  if (pending) throw new ApiError(400, "A backup is being restored already.");
  let head;
  try {
    head = (await gzipHead(plain)).toString("utf8");
  } catch {
    head = "";
  }
  if (!isDumpHead(head)) throw new ApiError(400, "This file isn't a backup of this app.");
  const request = new Date().toISOString();
  await writeStatusFile(INCOMING, plain);
  const code = await newRestoreCode();
  await writeStatusFile(REQUEST, JSON.stringify({ time: request, by }));
  pending = { request };
  finished = null;
  console.log(`Restoring a backup, asked by ${by}.`);
  watch();
  return code;
}

/** Restores an encrypted backup (`.sql.gz.enc`) made with `passphrase`; returns the code, as requestRestore */
async function restoreEncrypted(file, passphrase, by) {
  if (!Buffer.isBuffer(file) || file.length === 0) throw new ApiError(400, "Choose a backup file.");
  if (file.length > MAX_BACKUP_BYTES) throw new ApiError(400, "This file is too large to be a backup.");
  if (typeof passphrase !== "string" || passphrase === "") throw new ApiError(400, "Type the passphrase.");
  let plain;
  try {
    plain = await decryptBackup(file, passphrase);
  } catch (error) {
    throw new ApiError(400, error.message);
  }
  return requestRestore(plain, by);
}

module.exports = {
  MAX_BACKUP_BYTES,
  initRestore,
  restoreStatus,
  restoreGate,
  lastRestore,
  requestRestore,
  restoreEncrypted,
};
