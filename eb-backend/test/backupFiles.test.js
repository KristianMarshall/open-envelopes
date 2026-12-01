const { test } = require("node:test");
const assert = require("node:assert/strict");
const { isBackupName, backupList } = require("../utils/backupFiles");

test("only backup.sh's names count as backups", () => {
  assert.ok(isBackupName("budget-2026-12-01-0302.sql.gz"));
  assert.ok(isBackupName("budget-2026-12-01-0302-before-2.34.3.sql.gz"));
  assert.ok(isBackupName("budget-2026-12-01-0302-before-restore.sql.gz"));
  for (const name of [
    "../budget-2026-12-01-0302.sql.gz",
    "budget-2026-12-01-0302.sql.gz/../../etc/passwd",
    ".budget-2026-12-01-0302.sql.gz.partial",
    "budget-2026-12-01-0302.sql",
    "budget-2026-12-01-0302-a b.sql.gz",
    "budget-latest.sql.gz",
    "",
    undefined,
  ])
    assert.equal(isBackupName(name), false, String(name));
});

test("the list is the backups only, newest first", () => {
  const list = backupList([
    { name: "budget-2026-11-30-0300.sql.gz", size: 10, time: "2026-11-30T08:00:00.000Z" },
    { name: ".budget-2026-12-01-0300.sql.gz.partial", size: 1, time: "2026-12-01T08:00:00.000Z" },
    { name: "budget-2026-12-01-0300.sql.gz", size: 12, time: "2026-12-01T08:00:00.000Z" },
    { name: "notes.txt", size: 1, time: "2026-12-02T08:00:00.000Z" },
  ]);
  assert.deepEqual(
    list.map((entry) => entry.name),
    ["budget-2026-12-01-0300.sql.gz", "budget-2026-11-30-0300.sql.gz"],
  );
});
