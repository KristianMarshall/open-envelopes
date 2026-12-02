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

/** The backups, newest first ({ name, size, time }), or null when the folder can't be read */
async function listBackups() {
  const dir = backupsDir();
  if (!dir) return null;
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
  if (!dir || !isBackupName(name)) throw new ApiError(404, "No such backup.");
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

module.exports = { listBackups, readBackup };
