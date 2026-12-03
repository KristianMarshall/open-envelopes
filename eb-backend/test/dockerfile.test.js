// The backend must run as node itself, not `yarn start` (nodemon): after a
// restore the backend exits so that Docker starts it again and the migrations
// run on the restored data (Services/restore.service.js), and a failed start
// exits too. Under nodemon the container stayed up with nodemon waiting for a
// file change, so the backend never came back. The image's CMD says so, and
// the compose files must not override it with a `command:` of their own.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "../..");

test("the image runs node, so an exit ends the container", () => {
  const dockerfile = fs.readFileSync(path.join(__dirname, "../Dockerfile"), "utf8");
  const commands = dockerfile.split("\n").filter((line) => line.startsWith("CMD"));
  assert.deepEqual(commands, ['CMD [ "dumb-init", "node", "index.js" ]']);
});

/** The lines of the `backend` service, up to the next service */
function backendService(file) {
  const lines = fs.readFileSync(path.join(ROOT, file), "utf8").split("\n");
  const start = lines.indexOf("  backend:");
  assert.notEqual(start, -1, `${file} has no backend service`);
  const end = lines.findIndex((line, index) => index > start && /^ {0,2}\S/.test(line));
  return lines.slice(start + 1, end === -1 ? undefined : end);
}

for (const file of ["docker-compose-localDb.yml", "docker-compose-server.yml"]) {
  test(`${file} doesn't override the backend's command`, () => {
    assert.deepEqual(
      backendService(file).filter((line) => /^ {4}(command|entrypoint):/.test(line)),
      [],
    );
  });
}
