// Settings > Backups (docs/features/device-backups.md): the server's backups,
// sent encrypted with the household's passphrase. GET /backups answers
// { available, passphraseSetAt, backups: [{ name, size, time }] }
// (`available` is false when the backend can't see the backups folder,
// BACKUPS_DIR; `passphraseSetAt` is null before a passphrase is set);
// GET /backups/file/:name sends one as `<name>.enc` (utils/backupCrypto.js);
// PUT /backups/passphrase { passphrase } sets or changes the passphrase,
// which only ever lives here as a key (appSettings). `installID` names this
// budget's database (devices keep copies per install). The answer to GET also
// has `devices` ({ deviceID, label, userEmail, files, seenAt }, phase 2): the
// browsers keeping copies, which report them with
// POST /backups/devices { deviceID, label, files } (Backups/deviceCopies.js),
// and `lastRestore` (restore.json: the backup container's last answer, or
// null). Restores (phase 3; Services/restore.service.js): POST
// /backups/restore with an encrypted file as the body and its passphrase in
// x-backup-passphrase, or POST /backups/restore/server { name, passphrase }
// for one of the server's own, checked against the household's key; both
// answer 202 { state, code } and the backend closes until it is done; `code`
// is for a new passkey, when the backup comes from another address.
const express = require("express");
const router = express.Router();
const { settings, backupDeviceTable } = require("../db/queries");
const { asyncHandler } = require("../Middleware");
const ApiError = require("../utils/ApiError");
const crypto = require("crypto");
const { passphraseProblem, newKey, encryptBackup, deriveKey } = require("../utils/backupCrypto");
const { listBackups, readBackup } = require("../Services/backups.service");
const {
  MAX_BACKUP_BYTES,
  lastRestore,
  requestRestore,
  restoreEncrypted,
} = require("../Services/restore.service");

// A file to restore comes as its raw bytes (the browser's File); the
// passphrase as a header, URI-encoded (headers are Latin-1)
const rawBackup = express.raw({ type: "application/octet-stream", limit: MAX_BACKUP_BYTES });

function passphraseHeader(req) {
  try {
    return decodeURIComponent(req.get("x-backup-passphrase") ?? "");
  } catch {
    throw new ApiError(400, "Invalid passphrase header.");
  }
}

router.get(
  "/backups",
  asyncHandler(async (req, res) => {
    const [backups, key, devices, installID, restore] = await Promise.all([
      listBackups(),
      settings.getBackupKey(),
      backupDeviceTable.listDevices(),
      settings.getInstallID(),
      lastRestore(),
    ]);
    res.json({
      available: backups !== null,
      passphraseSetAt: key?.setAt ?? null,
      installID,
      backups: backups ?? [],
      devices,
      lastRestore: restore,
    });
  }),
);

router.get(
  "/backups/file/:name",
  asyncHandler(async (req, res) => {
    // The name first, so a name that isn't a backup is a 404 either way
    const plain = await readBackup(req.params.name);
    const key = await settings.getBackupKey();
    if (!key) throw new ApiError(400, "Set a passphrase for backups first.");
    const file = encryptBackup(plain, key);
    res.set("Cache-Control", "no-store");
    res.attachment(`${req.params.name}.enc`);
    res.type("application/octet-stream");
    res.send(file);
  }),
);

router.put(
  "/backups/passphrase",
  asyncHandler(async (req, res) => {
    const passphrase = req.body?.passphrase;
    const problem = passphraseProblem(passphrase);
    if (problem) throw new ApiError(400, problem);
    await settings.setBackupKey(await newKey(passphrase));
    const key = await settings.getBackupKey();
    res.json({ passphraseSetAt: key.setAt });
  }),
);

router.post(
  "/backups/devices",
  asyncHandler(async (req, res) => {
    const device = backupDeviceTable.deviceFromBody(req.body);
    await backupDeviceTable.saveDevice(req.user.userID, device);
    res.json(device);
  }),
);

router.post(
  "/backups/restore",
  rawBackup,
  asyncHandler(async (req, res) => {
    const code = await restoreEncrypted(req.body, passphraseHeader(req), req.user.userEmail);
    res.status(202).json({ state: "restoring", code });
  }),
);

// One of the server's own backups (plain files): the passphrase is checked
// against the household's key, so restoring from the app always needs it
router.post(
  "/backups/restore/server",
  asyncHandler(async (req, res) => {
    const { name, passphrase } = req.body ?? {};
    const key = await settings.getBackupKey();
    if (!key) throw new ApiError(400, "Set a passphrase for backups first.");
    if (typeof passphrase !== "string" || passphrase === "") throw new ApiError(400, "Type the passphrase.");
    const typed = await deriveKey(passphrase, key.salt);
    if (!crypto.timingSafeEqual(typed, key.key)) throw new ApiError(400, "Wrong passphrase.");
    const code = await requestRestore(await readBackup(name), req.user.userEmail);
    res.status(202).json({ state: "restoring", code });
  }),
);

module.exports = router;
