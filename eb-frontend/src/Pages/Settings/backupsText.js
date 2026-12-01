// The lines of Settings > Backups (BackupSettings.jsx), from GET /api/backups:
// a backup's size and the label backup.sh gave it. Times use updatesText.js's
// whenText.

/** "2.4 MB", "830 KB" or "512 bytes" */
export function sizeText(bytes) {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** What a backup was made for, from its name: "before 2.34.3", "before restore", or null for a nightly one */
export function backupLabel(name) {
  const label = name.match(/^budget-\d{4}-\d{2}-\d{2}-\d{4}-(.+)\.sql\.gz$/)?.[1];
  if (!label) return null;
  return label.replace(/^before-/, "before ").replaceAll("-", " ");
}
