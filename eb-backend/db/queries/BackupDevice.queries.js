// The devices that keep copies of the backups (docs/features/device-backups.md,
// phase 2): each browser reports the backups it holds, and Settings > Backups
// lists them. Written with querySql, so no SSE events. A device's report is
// read with deviceFromBody.
const { querySql } = require("../db");
const ApiError = require("../../utils/ApiError");
const { isBackupName } = require("../../utils/backupFiles");

// A browser's random ID (crypto.randomUUID)
const DEVICE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MAX_LABEL = 100;
const MAX_FILES = 10;
// A device not heard from in this many days drops off the list
const FORGET_DAYS = 60;

/** { deviceID, label, files } from a device's report; 400 for anything else */
function deviceFromBody(body) {
  const { deviceID, label, files } = body ?? {};
  if (typeof deviceID !== "string" || !DEVICE_ID.test(deviceID)) throw new ApiError(400, "Invalid device ID.");
  if (typeof label !== "string" || label.trim() === "" || label.length > MAX_LABEL)
    throw new ApiError(400, `The device's label must be 1 to ${MAX_LABEL} characters.`);
  if (!Array.isArray(files) || files.length > MAX_FILES || !files.every(isBackupName))
    throw new ApiError(400, `files must be a list of at most ${MAX_FILES} backup names.`);
  return { deviceID, label: label.trim(), files: [...new Set(files)] };
}

/** Saves what a device holds now, as the signed-in user's device */
function saveDevice(userID, { deviceID, label, files }) {
  return querySql(
    `INSERT INTO backupDevice (deviceID, userID, deviceLabel, deviceFiles, deviceSeenAt)
     VALUES (?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE userID = VALUES(userID), deviceLabel = VALUES(deviceLabel),
       deviceFiles = VALUES(deviceFiles), deviceSeenAt = VALUES(deviceSeenAt);`,
    [deviceID, userID, label, JSON.stringify(files)],
  );
}

/** The devices heard from lately, newest first: { deviceID, label, userEmail, files, seenAt } */
async function listDevices() {
  const rows = await querySql(
    `SELECT d.deviceID, d.deviceLabel, d.deviceFiles, d.deviceSeenAt, u.userEmail
     FROM backupDevice d JOIN user u ON u.userID = d.userID
     WHERE d.deviceSeenAt >= NOW() - INTERVAL ${FORGET_DAYS} DAY
     ORDER BY d.deviceSeenAt DESC;`,
  );
  return rows.map((row) => ({
    deviceID: row.deviceID,
    label: row.deviceLabel,
    userEmail: row.userEmail,
    files: parseFiles(row.deviceFiles),
    seenAt: row.deviceSeenAt,
  }));
}

const parseFiles = (text) => {
  try {
    const files = JSON.parse(text);
    return Array.isArray(files) ? files.filter(isBackupName) : [];
  } catch {
    return [];
  }
};

module.exports = { deviceFromBody, saveDevice, listDevices };
