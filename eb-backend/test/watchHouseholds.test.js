// The hosted households' watch (scripts/watch.mjs): which households it finds,
// and what it calls a problem. The backend's image doesn't have the script, so
// these run in a checkout only.
const { test, mock, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const SCRIPT = path.join(__dirname, "../../scripts/watch.mjs");
const skip = !fs.existsSync(SCRIPT) && "scripts/watch.mjs isn't here";

let folder;
beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "watch-"));
});
afterEach(() => {
  fs.rmSync(folder, { recursive: true });
  mock.restoreAll();
});

/** Makes a household's backups folder with one backup of that age */
function addHousehold(name, hoursOld) {
  const file = path.join(folder, name, "budget-2026-12-26-0302.sql.gz");
  fs.mkdirSync(path.dirname(file));
  fs.writeFileSync(file, "");
  const time = Date.now() / 1000 - hoursOld * 3600;
  fs.utimesSync(file, time, time);
}

/** Every address answers with the status given for its household, else 200 */
const answerWith = (statuses = {}) =>
  mock.method(globalThis, "fetch", async (url) => {
    const [name] = new URL(url).hostname.split(".");
    return new Response("", { status: statuses[name] ?? 200 });
  });

test("a household that answers and has a fresh backup is fine", { skip }, async () => {
  const { check } = await import(SCRIPT);
  addHousehold("smith", 20);
  const fetched = answerWith();
  assert.deepEqual(await check(folder, "example.com", 0), { count: 1, problems: [] });
  assert.equal(fetched.mock.calls[0].arguments[0], "https://smith.example.com/api/health");
});

test("a household that is down or misses its backup is named, and the others aren't", { skip }, async () => {
  const { check } = await import(SCRIPT);
  addHousehold("smith", 20);
  addHousehold("jones", 1);
  addHousehold("brown", 30);
  fs.mkdirSync(path.join(folder, "green"));
  answerWith({ jones: 503 });
  const { count, problems } = await check(folder, "example.com", 0);
  assert.equal(count, 4);
  assert.deepEqual(problems.toSorted(), [
    "brown: its newest backup is 30 hours old",
    "green: it has no backup",
    "jones: https://jones.example.com answers 503",
  ]);
});

test("one failed try isn't a problem when the next one works", { skip }, async () => {
  const { siteProblem } = await import(SCRIPT);
  const fetched = answerWith();
  fetched.mock.mockImplementationOnce(async () => {
    throw new TypeError("fetch failed");
  });
  assert.equal(await siteProblem("https://smith.example.com", 0), undefined);
  assert.equal(fetched.mock.callCount(), 2);
});

test("files and folders that aren't a household's are left out", { skip }, async () => {
  const { households } = await import(SCRIPT);
  addHousehold("smith", 1);
  fs.mkdirSync(path.join(folder, ".zfs"));
  fs.mkdirSync(path.join(folder, "Old backups"));
  fs.writeFileSync(path.join(folder, "notes"), "");
  assert.deepEqual(households(folder), ["smith"]);
});
