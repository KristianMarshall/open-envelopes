const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { readStatus, writeUpdateSettings } = require("../Services/statusFolder.service");

const TIME = "2026-11-27T08:02:11Z";

function withStatusDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eb-status-"));
  const previous = process.env.STATUS_DIR;
  process.env.STATUS_DIR = dir;
  t.after(() => {
    if (previous === undefined) delete process.env.STATUS_DIR;
    else process.env.STATUS_DIR = previous;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}

test("without STATUS_DIR nothing is read or written", async (t) => {
  const previous = process.env.STATUS_DIR;
  delete process.env.STATUS_DIR;
  t.after(() => {
    if (previous !== undefined) process.env.STATUS_DIR = previous;
  });
  assert.deepEqual(await readStatus(), {
    updater: null,
    update: null,
    backup: null,
    backupError: null,
    failedVersions: [],
  });
  await writeUpdateSettings({ autoUpdate: true, timeZone: "UTC", latest: "1.0.0" });
});

test("reads the files the containers wrote, and a broken one counts as missing", async (t) => {
  const dir = withStatusDir(t);
  fs.writeFileSync(path.join(dir, "backup.json"), JSON.stringify({ time: TIME, file: "a.sql.gz", kept: 2 }));
  fs.writeFileSync(path.join(dir, "updater.json"), "{ not json");
  fs.writeFileSync(path.join(dir, "failed-versions"), "2.30.0\nnot a version\n2.31.1\n");
  assert.deepEqual(await readStatus(), {
    updater: null,
    update: null,
    backup: { time: TIME, file: "a.sql.gz", kept: 2 },
    backupError: null,
    failedVersions: ["2.30.0", "2.31.1"],
  });
});

test("writes update-settings whole, leaving no temporary file", async (t) => {
  const dir = withStatusDir(t);
  await writeUpdateSettings({ autoUpdate: true, timeZone: "America/Toronto", latest: "2.29.0" });
  await writeUpdateSettings({ autoUpdate: false, timeZone: "America/Toronto", latest: null });
  assert.equal(fs.readFileSync(path.join(dir, "update-settings"), "utf8"), "autoUpdate=0\ntimeZone=America/Toronto\nlatest=\ninstallNow=\n");
  assert.deepEqual(fs.readdirSync(dir), ["update-settings"]);
});

test("a write that fails is logged, not thrown", async (t) => {
  const dir = withStatusDir(t);
  process.env.STATUS_DIR = path.join(dir, "missing");
  const logged = [];
  t.mock.method(console, "error", (message) => logged.push(message));
  await writeUpdateSettings({ autoUpdate: true, timeZone: null, latest: null });
  assert.equal(logged.length, 1);
  assert.match(logged[0], /Could not write/);
});
