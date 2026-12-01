const { test } = require("node:test");
const assert = require("node:assert/strict");
const { deviceFromBody } = require("../db/queries/BackupDevice.queries");

const deviceID = "0b9d8f3e-5c1a-4e2b-9f6d-7a8b9c0d1e2f";
const files = ["budget-2026-12-01-0302.sql.gz", "budget-2026-11-24-0302.sql.gz"];

test("a device's report is its ID, a label and the backups it holds", () => {
  assert.deepEqual(deviceFromBody({ deviceID, label: " Chrome on Android ", files, extra: 1 }), {
    deviceID,
    label: "Chrome on Android",
    files,
  });
  assert.deepEqual(deviceFromBody({ deviceID, label: "Chrome", files: [files[0], files[0]] }).files, [files[0]]);
  assert.deepEqual(deviceFromBody({ deviceID, label: "Chrome", files: [] }).files, []);
});

test("anything else is refused", () => {
  const refused = (body, pattern) => assert.throws(() => deviceFromBody(body), pattern);
  refused(undefined, /Invalid device ID/);
  refused({ deviceID: "not-an-id", label: "x", files }, /Invalid device ID/);
  refused({ deviceID: deviceID.toUpperCase(), label: "x", files }, /Invalid device ID/);
  refused({ deviceID, label: "", files }, /label/);
  refused({ deviceID, label: "x".repeat(101), files }, /label/);
  refused({ deviceID, label: 5, files }, /label/);
  refused({ deviceID, label: "x", files: "budget" }, /files/);
  refused({ deviceID, label: "x", files: ["../.env"] }, /files/);
  refused({ deviceID, label: "x", files: Array(11).fill(files[0]) }, /files/);
});
