const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { CODE_MS, newRestoreCode, restoreCodeWorks, endRestoreCode } = require("../Services/restoreCode.service");

function withStatusDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "eb-restore-code-"));
  const previous = process.env.STATUS_DIR;
  process.env.STATUS_DIR = dir;
  t.after(() => {
    if (previous === undefined) delete process.env.STATUS_DIR;
    else process.env.STATUS_DIR = previous;
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return path.join(dir, "restore-code.json");
}

test("a restore's code works until it is ended, and only its hash is saved", async (t) => {
  const file = withStatusDir(t);
  assert.equal(await restoreCodeWorks("anything"), false);
  const code = await newRestoreCode();
  assert.equal(fs.readFileSync(file, "utf8").includes(code), false);
  assert.equal(await restoreCodeWorks(code), true);
  for (const wrong of [undefined, null, "", {}, `${code}x`, JSON.parse(fs.readFileSync(file, "utf8")).hash])
    assert.equal(await restoreCodeWorks(wrong), false, String(wrong));
  await endRestoreCode();
  assert.equal(await restoreCodeWorks(code), false);
  await endRestoreCode();
});

test("the next restore's code replaces it", async (t) => {
  withStatusDir(t);
  const first = await newRestoreCode();
  const second = await newRestoreCode();
  assert.equal(await restoreCodeWorks(first), false);
  assert.equal(await restoreCodeWorks(second), true);
});

test("it expires after an hour", async (t) => {
  withStatusDir(t);
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-27T12:00:00Z") });
  const code = await newRestoreCode();
  t.mock.timers.tick(CODE_MS - 1);
  assert.equal(await restoreCodeWorks(code), true);
  t.mock.timers.tick(1);
  assert.equal(await restoreCodeWorks(code), false);
});

test("a damaged file, or no status folder, lets nobody in", async (t) => {
  const file = withStatusDir(t);
  const code = await newRestoreCode();
  const { hash } = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const text of ["", "{", "null", JSON.stringify({ hash }), JSON.stringify({ hash, expires: "soon" })]) {
    fs.writeFileSync(file, text);
    assert.equal(await restoreCodeWorks(code), false, text);
  }
  delete process.env.STATUS_DIR;
  assert.equal(await restoreCodeWorks(code), false);
  await endRestoreCode();
});
