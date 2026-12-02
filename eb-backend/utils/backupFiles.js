// The names in the backups folder (docs/features/device-backups.md): only files
// scripts/backup.sh makes are listed or sent, so a request can never name a
// path. Pure; the folder is read by Services/backups.service.js.

// backup.sh's own pattern: budget-<date>-<time>[-<label>].sql.gz
const BACKUP_NAME = /^budget-\d{4}-\d{2}-\d{2}-\d{4}(-[A-Za-z0-9.]+)*\.sql\.gz$/;

const isBackupName = (name) => typeof name === "string" && BACKUP_NAME.test(name);

/**
 * The backups among a folder's entries, newest first: entries are
 * { name, size, time } (time an ISO string, the file's modification time).
 */
const backupList = (entries) =>
  entries
    .filter((entry) => isBackupName(entry.name))
    .sort((a, b) => b.time.localeCompare(a.time) || b.name.localeCompare(a.name));

module.exports = { isBackupName, backupList };
