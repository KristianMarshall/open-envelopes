// The status folder (STATUS_DIR, a volume shared with the backup and updater
// containers; docs/plans/backups-and-auto-updates.md): reads what they report
// for GET /api/updates and writes the update-settings file the updater reads.
// With STATUS_DIR unset (development, most e2e runs) nothing is read or
// written. The parsing is in utils/statusFiles.js.
const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");
const {
  parseBackup,
  parseBackupError,
  parseUpdater,
  parseUpdate,
  parseFailedVersions,
  updateSettingsText,
} = require("../utils/statusFiles");

// The files are a few hundred bytes; anything much larger isn't ours
const MAX_FILE_BYTES = 64 * 1024;

/** A file's text, or null when it is missing, unreadable or too large */
async function readText(name) {
  try {
    const file = path.join(process.env.STATUS_DIR, name);
    if ((await fs.stat(file)).size > MAX_FILE_BYTES) return null;
    return await fs.readFile(file, "utf8");
  } catch {
    return null;
  }
}

/**
 * What the containers reported, each null when missing or broken:
 * { updater, update, backup, backupError }, and failedVersions (the versions
 * an update went back from, [] when none); all empty without STATUS_DIR.
 */
async function readStatus() {
  if (!process.env.STATUS_DIR)
    return { updater: null, update: null, backup: null, backupError: null, failedVersions: [] };
  const [updater, update, backup, backupError, failedVersions] = await Promise.all([
    readText("updater.json").then(parseUpdater),
    readText("update.json").then(parseUpdate),
    readText("backup.json").then(parseBackup),
    readText("backup-error.json").then(parseBackupError),
    readText("failed-versions").then(parseFailedVersions),
  ]);
  return { updater, update, backup, backupError, failedVersions };
}

/**
 * Writes update-settings ({ autoUpdate, timeZone, latest, installNow }) through a
 * temporary file in the same folder and a rename, so the updater never reads
 * half of it. A failure is logged, never thrown.
 */
async function writeUpdateSettings(values) {
  if (!process.env.STATUS_DIR) return;
  const file = path.join(process.env.STATUS_DIR, "update-settings");
  const temporary = `${file}.${crypto.randomUUID()}.tmp`;
  try {
    await fs.writeFile(temporary, updateSettingsText(values));
    await fs.rename(temporary, file);
  } catch (error) {
    console.error(`Could not write ${file}: ${error.message}`);
    await fs.rm(temporary, { force: true }).catch(() => {});
  }
}

module.exports = { readStatus, writeUpdateSettings };
