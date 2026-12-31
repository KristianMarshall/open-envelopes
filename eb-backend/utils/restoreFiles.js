// The files of a restore from the app (docs/features/device-backups.md, phase 3),
// pure and unit-tested (test/restoreFiles.test.js): whether a file's start is
// a database dump, and the backup container's answer (restore.json in the
// status folder), which is read as untrusted like the other status files, and
// the saved code of whoever restored (Services/restoreCode.service.js).
const MAX_TEXT = 300;

/** True when the start of a backup's text is a mariadb-dump or mysqldump file */
const isDumpHead = (text) => /^-- (MariaDB|MySQL) dump/m.test(text.slice(0, 4096));

const isTime = (value) => typeof value === "string" && !Number.isNaN(Date.parse(value));

/**
 * restore.json: { time, request, result: "restored" | "failed", error }, or
 * null when it is missing or not of that shape. `request` is the time of the
 * request it answers.
 */
function parseRestoreResult(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data || !isTime(data.time) || !isTime(data.request)) return null;
  if (data.result !== "restored" && data.result !== "failed") return null;
  const error = typeof data.error === "string" ? data.error.slice(0, MAX_TEXT) : "";
  return { time: data.time, request: data.request, result: data.result, error };
}

/** restore-request.json: { time, by }, or null */
function parseRestoreRequest(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  return data && isTime(data.time) ? { time: data.time, by: typeof data.by === "string" ? data.by.slice(0, MAX_TEXT) : "" } : null;
}

/** restore-code.json: { hash, expires }, or null */
function parseRestoreCode(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data || typeof data.hash !== "string" || !isTime(data.expires)) return null;
  return { hash: data.hash, expires: data.expires };
}

module.exports = { isDumpHead, parseRestoreResult, parseRestoreRequest, parseRestoreCode };
