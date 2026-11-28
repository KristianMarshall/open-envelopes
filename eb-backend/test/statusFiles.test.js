const test = require("node:test");
const assert = require("node:assert/strict");
const {
  parseBackup,
  parseBackupError,
  parseUpdater,
  parseUpdate,
  parseFailedVersions,
  statusSections,
  isTimeZone,
  updateSettingsText,
  installProblem,
} = require("../utils/statusFiles");

const TIME = "2026-11-27T08:02:11Z";

test("backup.json is read with its file and count", () => {
  assert.deepEqual(parseBackup(JSON.stringify({ time: TIME, file: "budget-2026-11-27-0302.sql.gz", kept: 23 })), {
    time: TIME,
    file: "budget-2026-11-27-0302.sql.gz",
    kept: 23,
  });
});

test("a missing, broken or wrong-shaped file counts as missing", () => {
  for (const text of [null, "", "{", "[]", "null", '"text"', "5", JSON.stringify({ file: "a" })])
    assert.equal(parseBackup(text), null, String(text));
  for (const time of ["yesterday", "2026-11-27", "2026-13-45T99:99:99Z", 1764230531000, null])
    assert.equal(parseUpdater(JSON.stringify({ time, running: "2.28.0" })), null, String(time));
});

test("a value of the wrong shape counts as missing, and strings are cut to 300 characters", () => {
  assert.deepEqual(parseBackup(JSON.stringify({ time: TIME, file: 5, kept: -1 })), { time: TIME, file: null, kept: null });
  assert.deepEqual(parseBackup(JSON.stringify({ time: TIME, file: "a", kept: 2.5 })), { time: TIME, file: "a", kept: null });
  assert.equal(parseBackupError(JSON.stringify({ time: TIME, error: "x".repeat(1000) })).error.length, 300);
  assert.deepEqual(parseBackupError(JSON.stringify({ time: TIME })), { time: TIME, error: null });
});

test("times with an offset or fractions of a second are accepted", () => {
  assert.equal(parseUpdater(JSON.stringify({ time: "2026-11-27T03:02:11-05:00", running: "" })).time, "2026-11-27T03:02:11-05:00");
  assert.equal(parseUpdater(JSON.stringify({ time: "2026-11-27T08:02:11.123Z", running: "" })).time, "2026-11-27T08:02:11.123Z");
});

test("versions must look like 2.28.0, else they are unknown", () => {
  assert.deepEqual(parseUpdater(JSON.stringify({ time: TIME, running: "2.28.0" })), { time: TIME, running: "2.28.0" });
  assert.equal(parseUpdater(JSON.stringify({ time: TIME, running: "latest" })).running, "");
  assert.equal(parseUpdater(JSON.stringify({ time: TIME, running: "2.28.0; rm -rf /" })).running, "");
  assert.equal(parseUpdater(JSON.stringify({ time: TIME })).running, "");
});

test("update.json needs a known result", () => {
  const update = { time: TIME, from: "2.28.0", to: "2.29.0", result: "rolled-back", message: "The check timed out." };
  assert.deepEqual(parseUpdate(JSON.stringify(update)), update);
  for (const result of ["updated", "needs-help"]) assert.equal(parseUpdate(JSON.stringify({ ...update, result })).result, result);
  assert.equal(parseUpdate(JSON.stringify({ ...update, result: "exploded" })), null);
  assert.deepEqual(parseUpdate(JSON.stringify({ time: TIME, result: "updated", to: 3 })), {
    time: TIME,
    from: "",
    to: "",
    result: "updated",
    message: null,
  });
});

test("autoUpdate shows only while the updater's heartbeat is from the last 30 minutes", () => {
  const now = Date.parse(TIME);
  const update = { time: TIME, from: "2.28.0", to: "2.29.0", result: "updated", message: null };
  const files = { updater: { time: TIME, running: "2.29.0" }, update, backup: null, backupError: null };
  assert.deepEqual(statusSections(files, { autoUpdate: true, now: now + 29 * 60 * 1000 }), {
    autoUpdate: { enabled: true, running: "2.29.0", last: update },
    backup: null,
  });
  assert.equal(statusSections(files, { autoUpdate: true, now: now + 31 * 60 * 1000 }).autoUpdate, null);
  assert.equal(statusSections({ ...files, updater: null }, { autoUpdate: true, now }).autoUpdate, null);
  assert.equal(statusSections({ ...files, update: null }, { autoUpdate: false, now }).autoUpdate.last, null);
});

test("backup shows once either backup file exists", () => {
  const backup = { time: TIME, file: "a.sql.gz", kept: 3 };
  const backupError = { time: TIME, error: "No space left" };
  const none = { updater: null, update: null, backup: null, backupError: null };
  assert.equal(statusSections(none, { autoUpdate: false, now: 0 }).backup, null);
  assert.deepEqual(statusSections({ ...none, backup }, { autoUpdate: false, now: 0 }).backup, { last: backup, error: null });
  assert.deepEqual(statusSections({ ...none, backupError }, { autoUpdate: false, now: 0 }).backup, { last: null, error: backupError });
});

test("time zones must match the updater's pattern and be known to Intl", () => {
  for (const zone of ["America/Toronto", "UTC", "America/Argentina/Buenos_Aires", "Etc/GMT+5"]) assert.ok(isTimeZone(zone), zone);
  for (const zone of ["Mars/Olympus", "America/Toronto\nlatest=9.9.9", "../etc", "", "A/B/C/D", 5, null, `${"A".repeat(65)}`])
    assert.equal(isTimeZone(zone), false, String(zone));
});

test("update-settings has its four lines, empty for what is unknown", () => {
  assert.equal(
    updateSettingsText({ autoUpdate: true, timeZone: "America/Toronto", latest: "2.29.0" }),
    "autoUpdate=1\ntimeZone=America/Toronto\nlatest=2.29.0\ninstallNow=\n",
  );
  assert.equal(
    updateSettingsText({ autoUpdate: false, timeZone: null, latest: null }),
    "autoUpdate=0\ntimeZone=\nlatest=\ninstallNow=\n",
  );
  assert.equal(
    updateSettingsText({ autoUpdate: false, timeZone: null, latest: "2.32.0", installNow: "2.32.0" }),
    "autoUpdate=0\ntimeZone=\nlatest=2.32.0\ninstallNow=2.32.0\n",
  );
  // Nothing that isn't a time zone or a version reaches the file
  assert.equal(
    updateSettingsText({
      autoUpdate: false,
      timeZone: "x\nautoUpdate=1",
      latest: "1.0.0\nautoUpdate=1",
      installNow: "1.0.0\nautoUpdate=1",
    }),
    "autoUpdate=0\ntimeZone=\nlatest=\ninstallNow=\n",
  );
});

test("failed-versions keeps only the lines that are versions", () => {
  assert.deepEqual(parseFailedVersions("2.30.0\n\n  2.31.1 \nlatest\n"), ["2.30.0", "2.31.1"]);
  assert.deepEqual(parseFailedVersions(null), []);
});

test("Update now needs the updater, a newer version that hasn't failed, and no update under way", () => {
  const autoUpdate = { enabled: false, running: "2.31.0", last: null };
  const ok = { autoUpdate, latest: "2.32.0", failedVersions: [], installing: null };
  assert.equal(installProblem(ok), null);
  // An unlabelled install counts as older than any version
  assert.equal(installProblem({ ...ok, autoUpdate: { ...autoUpdate, running: "" } }), null);
  assert.match(installProblem({ ...ok, autoUpdate: null }), /aren't set up/);
  assert.match(installProblem({ ...ok, latest: null }), /no newer version/);
  assert.match(installProblem({ ...ok, latest: "2.31.0" }), /no newer version/);
  assert.match(installProblem({ ...ok, failedVersions: ["2.32.0"] }), /didn't start last time/);
  assert.match(
    installProblem({ ...ok, installing: { version: "2.32.0", since: "2026-11-28T05:00:00.000Z" } }),
    /already being installed/,
  );
});
