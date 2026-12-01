// Settings > Backups (docs/plans/device-backups.md): the server's backups,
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
// POST /backups/devices { deviceID, label, files } (Backups/deviceCopies.js).
const express = require("express");
const router = express.Router();
const { settings, backupDeviceTable } = require("../db/queries");
const { asyncHandler } = require("../Middleware");
const ApiError = require("../utils/ApiError");
const { passphraseProblem, newKey, encryptBackup } = require("../utils/backupCrypto");
const { listBackups, readBackup } = require("../Services/backups.service");

router.get(
  "/backups",
  asyncHandler(async (req, res) => {
    const [backups, key, devices, installID] = await Promise.all([
      listBackups(),
      settings.getBackupKey(),
      backupDeviceTable.listDevices(),
      settings.getInstallID(),
    ]);
    res.json({
      available: backups !== null,
      passphraseSetAt: key?.setAt ?? null,
      installID,
      backups: backups ?? [],
      devices,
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

module.exports = router;
