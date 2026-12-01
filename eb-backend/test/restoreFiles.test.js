const { test } = require("node:test");
const assert = require("node:assert/strict");
const { isDumpHead, parseRestoreResult, parseRestoreRequest } = require("../utils/restoreFiles");

test("a dump starts with mariadb-dump's or mysqldump's header, after MariaDB's sandbox line", () => {
  assert.ok(isDumpHead("-- MariaDB dump 10.19  Distrib 12.0.2-MariaDB\n--\n"));
  assert.ok(isDumpHead("/*M!999999\\- enable the sandbox mode */ \n-- MariaDB dump 10.19\n"));
  assert.ok(isDumpHead("-- MySQL dump 10.13  Distrib 8.0.36\n"));
  assert.equal(isDumpHead("hello"), false);
  assert.equal(isDumpHead(`${"x".repeat(5000)}\n-- MariaDB dump`), false);
});

const TIME = "2026-12-01T08:02:11Z";

test("restore.json is read only in its shape", () => {
  assert.deepEqual(parseRestoreResult(JSON.stringify({ time: TIME, request: TIME, result: "restored" })), {
    time: TIME,
    request: TIME,
    result: "restored",
    error: "",
  });
  assert.equal(
    parseRestoreResult(JSON.stringify({ time: TIME, request: TIME, result: "failed", error: "x".repeat(400) })).error.length,
    300,
  );
  for (const text of ["", "{", "null", JSON.stringify({ time: TIME, request: TIME, result: "maybe" }), JSON.stringify({ time: "soon", request: TIME, result: "restored" }), JSON.stringify({ time: TIME, result: "restored" })])
    assert.equal(parseRestoreResult(text), null, text);
});

test("restore-request.json needs a time", () => {
  assert.deepEqual(parseRestoreRequest(JSON.stringify({ time: TIME, by: "Kris" })), { time: TIME, by: "Kris" });
  assert.equal(parseRestoreRequest(JSON.stringify({ by: "Kris" })), null);
  assert.equal(parseRestoreRequest("nope"), null);
});
