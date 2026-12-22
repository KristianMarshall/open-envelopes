// The backups folder, read-only (BACKUPS_DIR, the backup service's folder
// mounted into the backend; docs/features/device-backups.md). Unset, there is
// nothing to list or send (development, most e2e runs). The names it accepts
// are in utils/backupFiles.js.
const fs = require("fs/promises");
const path = require("path");
const ApiError = require("../utils/ApiError");
const { isBackupName, backupList } = require("../utils/backupFiles");

// Far more than a budget's backup; a bigger file would be read into memory
const MAX_BACKUP_BYTES = 200 * 1024 * 1024;

const backupsDir = () => process.env.BACKUPS_DIR || null;

// Asks backup.sh to put a deleted budget's backups away (`{ "time": ... }`)
const ARCHIVE_REQUEST = "deleted-budget.json";
const archiveRequest = () => path.join(process.env.STATUS_DIR, ARCHIVE_REQUEST);

/**
 * After the last person deleted the budget: asks the backup container, through
 * the status folder like a restore, to move its backups to a deleted-<time>
 * folder, which it deletes 30 days later (this folder is read-only here).
 * Also called at each start while no new budget has begun, in case the first
 * request was never written; asking twice is harmless.
 * @param {Date|null} deletedAt - Nothing to do when null
 */
async function archiveDeletedBackups(deletedAt) {
  if (!deletedAt || !process.env.STATUS_DIR) return;
  const target = archiveRequest();
  await fs.writeFile(`${target}.tmp`, JSON.stringify({ time: deletedAt.toISOString() }));
  await fs.rename(`${target}.tmp`, target);
}

// Until backup.sh has moved them, the files still belong to the deleted
// budget: whoever starts the next one must not see them
async function archivePending() {
  if (!process.env.STATUS_DIR) return false;
  return fs.access(archiveRequest()).then(
    () => true,
    () => false,
  );
}

/** The backups, newest first ({ name, size, time }), or null when the folder can't be read */
async function listBackups() {
  const dir = backupsDir();
  if (!dir) return null;
  if (await archivePending()) return [];
  try {
    const names = (await fs.readdir(dir)).filter(isBackupName);
    const entries = await Promise.all(
      names.map(async (name) => {
        const stat = await fs.stat(path.join(dir, name));
        return { name, size: stat.size, time: stat.mtime.toISOString() };
      }),
    );
    return backupList(entries);
  } catch (error) {
    console.error("The backups folder can't be read:", error.message);
    return null;
  }
}

/** One backup's bytes; 404 for a name that isn't a backup in the folder */
async function readBackup(name) {
  const dir = backupsDir();
  if (!dir || !isBackupName(name) || (await archivePending())) throw new ApiError(404, "No such backup.");
  const file = path.join(dir, name);
  let stat;
  try {
    stat = await fs.stat(file);
  } catch {
    throw new ApiError(404, "No such backup.");
  }
  if (!stat.isFile()) throw new ApiError(404, "No such backup.");
  if (stat.size > MAX_BACKUP_BYTES) throw new ApiError(400, "This backup is too large to download from the app.");
  return fs.readFile(file);
}

module.exports = { listBackups, readBackup, archiveDeletedBackups };
