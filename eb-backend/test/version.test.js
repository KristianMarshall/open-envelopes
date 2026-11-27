const test = require("node:test");
const assert = require("node:assert/strict");
const { compareVersions, highestVersion } = require("../utils/version");

test("versions compare by number, part by part", () => {
  assert.ok(compareVersions("2.10.0", "2.9.0") > 0);
  assert.ok(compareVersions("2.28.0", "2.28.1") < 0);
  assert.ok(compareVersions("3.0.0", "2.99.99") > 0);
  assert.equal(compareVersions("2.28.0", "2.28.0"), 0);
});

test("the highest version among an image's tags, skipping other tags", () => {
  assert.equal(highestVersion(["latest", "2.9.0", "2.28.0", "2.10.3", "sha-abc"]), "2.28.0");
  assert.equal(highestVersion(["latest"]), null);
  assert.equal(highestVersion([]), null);
});
