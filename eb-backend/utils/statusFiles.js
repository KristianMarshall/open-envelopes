// The pure parts of the status folder (docs/plans/backups-and-auto-updates.md,
// "The status folder"), which the backup and updater containers share with
// the backend: reading the JSON files they write, building the backend's
// update-settings file, and what GET /api/updates says about them.
// Services/statusFolder.service.js does the file reading and writing.
//
// The files are untrusted (another container writes them), so every value is
// checked: one of the wrong shape counts as missing, strings are cut to 300
// characters, and a file without a valid time counts as missing altogether.
const { compareVersions } = require("./version");

const MAX_TEXT = 300;
const VERSION = /^[0-9]+\.[0-9]+\.[0-9]+$/;
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})$/;
const TIME_ZONE = /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/;
const UPDATE_RESULTS = ["updated", "rolled-back", "needs-help"];
// The updater writes its heartbeat every 30 seconds; older means it stopped
const UPDATER_FRESH_MS = 30 * 60 * 1000;

/** The file's object, or null for missing text, broken JSON or another kind of value */
function parseObject(text) {
  if (typeof text !== "string") return null;
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

const timeOf = (value) =>
  typeof value === "string" && ISO_TIME.test(value) && !Number.isNaN(Date.parse(value)) ? value : null;
const textOf = (value) => (typeof value === "string" ? value.slice(0, MAX_TEXT) : null);
/** A version, or "" when unknown (as the writers write it) */
const versionOf = (value) => (typeof value === "string" && VERSION.test(value) ? value : "");
const countOf = (value) => (Number.isInteger(value) && value >= 0 ? value : null);

/** backup.json: { time, file, kept } */
function parseBackup(text) {
  const data = parseObject(text);
  const time = timeOf(data?.time);
  return time ? { time, file: textOf(data.file), kept: countOf(data.kept) } : null;
}

/** backup-error.json: { time, error } */
function parseBackupError(text) {
  const data = parseObject(text);
  const time = timeOf(data?.time);
  return time ? { time, error: textOf(data.error) } : null;
}

/** updater.json, the updater's heartbeat: { time, running } */
function parseUpdater(text) {
  const data = parseObject(text);
  const time = timeOf(data?.time);
  return time ? { time, running: versionOf(data.running) } : null;
}

/** update.json, the last update: { time, from, to, result, message } */
function parseUpdate(text) {
  const data = parseObject(text);
  const time = timeOf(data?.time);
  if (!time || !UPDATE_RESULTS.includes(data.result)) return null;
  return { time, from: versionOf(data.from), to: versionOf(data.to), result: data.result, message: textOf(data.message) };
}

/** failed-versions, the versions an update went back from (one per line): the valid ones */
function parseFailedVersions(text) {
  if (typeof text !== "string") return [];
  return text.split("\n").map((line) => line.trim()).filter((line) => VERSION.test(line));
}

/**
 * The autoUpdate and backup parts of GET /api/updates from the parsed files
 * (each null when missing): autoUpdate is null unless the updater's
 * heartbeat is from the last 30 minutes, backup null unless a backup has
 * reported.
 */
function statusSections({ updater, update, backup, backupError }, { autoUpdate, now }) {
  const fresh = updater && now - Date.parse(updater.time) <= UPDATER_FRESH_MS;
  return {
    autoUpdate: fresh ? { enabled: autoUpdate, running: updater.running, last: update } : null,
    backup: backup || backupError ? { last: backup, error: backupError } : null,
  };
}

/** Whether a time zone is one the updater accepts and Intl knows ("America/Toronto") */
function isTimeZone(value) {
  if (typeof value !== "string" || value.length > 64 || !TIME_ZONE.test(value)) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/**
 * The update-settings file the updater reads: shell-friendly key=value lines.
 * `latest` is empty when unknown or the check is off, `timeZone` when unknown,
 * `installNow` unless someone pressed Update now (then the version to install
 * at once, whatever the hour).
 */
function updateSettingsText({ autoUpdate, timeZone, latest, installNow }) {
  return [
    `autoUpdate=${autoUpdate ? 1 : 0}`,
    `timeZone=${isTimeZone(timeZone) ? timeZone : ""}`,
    `latest=${versionOf(latest)}`,
    `installNow=${versionOf(installNow)}`,
    "",
  ].join("\n");
}

/**
 * Why Update now (POST /api/updates/install) can't install `latest`, or null
 * when it can: the updater must be reporting (`autoUpdate`, the section of
 * GET /api/updates), the version must be newer than the running one (an
 * unlabelled install counts as older, as for the updater), must not have
 * been rolled back before, and no update may be under way.
 */
function installProblem({ autoUpdate, latest, failedVersions, installing }) {
  if (!autoUpdate) return "Automatic updates aren't set up on this install, so it can't update itself.";
  if (installing) return `Version ${installing.version} is already being installed.`;
  if (!versionOf(latest) || (autoUpdate.running && compareVersions(latest, autoUpdate.running) <= 0))
    return "There's no newer version to install.";
  if (failedVersions.includes(latest))
    return `Version ${latest} didn't start last time and the budget went back, so it won't be installed again. See update.log in the budget's folder.`;
  return null;
}

module.exports = {
  parseBackup,
  parseBackupError,
  parseUpdater,
  parseUpdate,
  parseFailedVersions,
  statusSections,
  installProblem,
  isTimeZone,
  updateSettingsText,
};
