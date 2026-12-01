// The lines of Settings > Display's "Updates" section (UpdatesSection.jsx)
// and of Settings > Backups (BackupSettings.jsx), from GET /api/updates: the
// last backup, a failed one, and what the last automatic update did. Times show in the browser's zone,
// as "today, 3:02 a.m.", "yesterday, ..." or "Nov 26, ...".
import { DateTime } from "luxon";

const UPDATE_LOG = "See update.log in the budget's folder.";

function dayText(date, now) {
  if (date.hasSame(now, "day")) return "today";
  if (date.hasSame(now.minus({ days: 1 }), "day")) return "yesterday";
  return date.toFormat(date.year === now.year ? "MMM d" : "MMM d, yyyy");
}

/** "today, 3:02 a.m." for an ISO time */
export function whenText(iso, now = DateTime.now()) {
  const date = DateTime.fromISO(iso).setLocale("en-US");
  const clock = date.toFormat("h:mm a").replace("AM", "a.m.").replace("PM", "p.m.");
  return `${dayText(date, now)}, ${clock}`;
}

/** "Last backup: today, 3:02 a.m. (23 kept in the budget's backups folder)", or null before the first */
export function backupText(backup, now = DateTime.now()) {
  if (!backup?.last) return null;
  const kept = backup.last.kept === null ? "" : ` (${backup.last.kept} kept in the budget's backups folder)`;
  return `Last backup: ${whenText(backup.last.time, now)}${kept}`;
}

/** The warning when the newest backup attempt failed (its error is newer than the last backup), else null */
export function backupFailureText(backup, now = DateTime.now()) {
  const { last, error } = backup ?? {};
  if (!error || (last && Date.parse(last.time) >= Date.parse(error.time))) return null;
  const reason = error.error ? `: ${error.error}` : ".";
  return `The backup ${whenText(error.time, now)} failed${reason}`;
}

/** What the last automatic update did ("Updated to 2.29.0 on Nov 26"), or null when there was none */
export function lastUpdateText(last, now = DateTime.now()) {
  if (!last) return null;
  const to = last.to || "a new version";
  const from = last.from || "the version before";
  if (last.result === "updated") {
    const day = dayText(DateTime.fromISO(last.time).setLocale("en-US"), now);
    return `Updated to ${to} ${day === "today" || day === "yesterday" ? day : `on ${day}`}`;
  }
  if (last.result === "rolled-back")
    return `The update to ${to} didn't start, so the budget went back to ${from}. ${UPDATE_LOG}`;
  // needs-help: the updater's own message says what went wrong (the backup
  // before the update failed, or going back failed too)
  return `${last.message || `The update to ${to} needs your help.`} ${UPDATE_LOG}`;
}
