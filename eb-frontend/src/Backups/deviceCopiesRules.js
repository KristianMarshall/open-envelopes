// The rules of the copies each device keeps (docs/features/device-backups.md,
// phase 2), pure and unit-tested: which of the server's backups to keep, what
// to call this device, and what Settings > Backups says about each device.
import { DateTime } from "luxon";
import { whenText } from "../Pages/Settings/updatesText";

const DAY = 24 * 60 * 60 * 1000;
// Settings warns when no device has a copy this recent
const STALE_DAYS = 7;

/**
 * The backups a device keeps, from the server's list (newest first): the
 * newest, the newest at least a week older, and the newest at least a month
 * older, so a bad day can be stepped back from.
 */
export function copiesToKeep(backups) {
  if (backups.length === 0) return [];
  const newest = Date.parse(backups[0].time);
  const olderBy = (days) => backups.find((backup) => newest - Date.parse(backup.time) >= days * DAY);
  return [...new Set([backups[0], olderBy(7), olderBy(30)].filter(Boolean).map((backup) => backup.name))];
}

const BROWSERS = [
  [/Edg\//, "Edge"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/OPR\//, "Opera"],
  [/Firefox\//, "Firefox"],
  [/Chrome\//, "Chrome"],
  [/Safari\//, "Safari"],
];
const SYSTEMS = [
  [/Android/, "Android"],
  [/iPhone|iPad/, "iOS"],
  [/Windows/, "Windows"],
  [/Mac OS X|Macintosh/, "macOS"],
  [/CrOS/, "ChromeOS"],
  [/Linux/, "Linux"],
];

const firstMatch = (list, text) => list.find(([pattern]) => pattern.test(text))?.[1];

/** "Chrome on Android", from the browser's user agent */
export function deviceLabel(userAgent = "") {
  const browser = firstMatch(BROWSERS, userAgent) ?? "A browser";
  const system = firstMatch(SYSTEMS, userAgent);
  return system ? `${browser} on ${system}` : browser;
}

/** When a backup was made: the server's time for it, else the date and time in its name */
export function backupTime(name, backups) {
  const listed = backups.find((backup) => backup.name === name);
  if (listed) return listed.time;
  const match = name.match(/^budget-(\d{4}-\d{2}-\d{2})-(\d{2})(\d{2})/);
  return match ? DateTime.fromISO(`${match[1]}T${match[2]}:${match[3]}`).toISO() : null;
}

/** The newest backup a device holds, as an ISO time, or null */
export function newestCopy(device, backups) {
  const times = device.files.map((name) => backupTime(name, backups)).filter(Boolean);
  return times.length ? times.reduce((a, b) => (Date.parse(a) > Date.parse(b) ? a : b)) : null;
}

/** A device's line: "Newest copy from today, 3:02 a.m. · 3 copies" or "No copies" */
export function deviceText(device, backups, now = DateTime.now()) {
  const newest = newestCopy(device, backups);
  if (!newest) return "No copies";
  const count = device.files.length === 1 ? "1 copy" : `${device.files.length} copies`;
  return `Newest copy from ${whenText(newest, now)} · ${count}`;
}

/** True when no device holds a copy from the last week */
export function copiesAreStale(devices, backups, now = DateTime.now()) {
  const since = now.toMillis() - STALE_DAYS * DAY;
  return !devices.some((device) => {
    const newest = newestCopy(device, backups);
    return newest && Date.parse(newest) >= since;
  });
}

/**
 * The "Can't reach the server" screen's groups of copies, from heldCopies():
 * this budget's first, then other budgets' (after a reinstall), each
 * [{ installID, title, files }]. A device whose last check didn't record its
 * budget (copies made before v2.39.0) calls a lone budget "This budget" and
 * several "A budget".
 */
export function copyGroups({ currentInstallID, installs }) {
  const isCurrent = (install) =>
    currentInstallID ? install.installID === currentInstallID : installs.length === 1;
  const title = (install) => {
    if (isCurrent(install)) return "This budget";
    return currentInstallID ? "Another budget" : "A budget";
  };
  return [...installs]
    .sort((a, b) => isCurrent(b) - isCurrent(a))
    .map((install) => ({ installID: install.installID, title: title(install), files: install.files }));
}
