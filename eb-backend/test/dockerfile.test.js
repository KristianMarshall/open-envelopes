// The backend's image must run node itself, not `yarn start` (nodemon): after
// a restore the backend exits so that Docker starts it again and the
// migrations run on the restored data (Services/restore.service.js), and a
// failed start exits too. Under nodemon the container stayed up with nodemon
// waiting for a file change, so the backend never came back.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("the image runs node, so an exit ends the container", () => {
  const dockerfile = fs.readFileSync(path.join(__dirname, "../Dockerfile"), "utf8");
  const commands = dockerfile.split("\n").filter((line) => line.startsWith("CMD"));
  assert.deepEqual(commands, ['CMD [ "dumb-init", "node", "index.js" ]']);
});
