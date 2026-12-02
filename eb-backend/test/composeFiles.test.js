// The two compose files that run the backend list its environment each: the
// self-hosted install's (docker-compose-localDb.yml) and the dev and prod
// stacks' (docker-compose-server.yml). A variable added to one and not the
// other never reaches those installs, so this checks the names match (the
// values differ: the database, for one). Compose's `extends` could share one
// list, but it reads the whole other file, setup checks included
// (docs/features/compose-files.md).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "../..");
const SELF_HOSTED = path.join(ROOT, "docker-compose-localDb.yml");
const SERVER = path.join(ROOT, "docker-compose-server.yml");

/**
 * The variable names under the `backend` service's `environment:`, read line
 * by line (both files keep it a two-space-indented map of NAME: value)
 */
function backendVariables(file) {
  const lines = fs.readFileSync(file, "utf8").split("\n");
  const start = lines.indexOf("  backend:");
  assert.notEqual(start, -1, `${path.basename(file)} has no backend service`);
  const names = [];
  let inEnvironment = false;
  for (const line of lines.slice(start + 1)) {
    if (/^ {0,2}\S/.test(line)) break; // the next service, or the end of them
    if (line === "    environment:") {
      inEnvironment = true;
      continue;
    }
    if (!inEnvironment || /^\s*(#|$)/.test(line)) continue;
    const name = /^ {6}([A-Z0-9_]+):/.exec(line);
    if (!name) break; // the next key of the service
    names.push(name[1]);
  }
  return names.toSorted();
}

// The backend's image has neither file, so the check runs in a checkout only
test(
  "the server file's backend gets the same variables as the self-hosted one's",
  { skip: !fs.existsSync(SERVER) && "the compose files aren't here" },
  () => {
    const selfHosted = backendVariables(SELF_HOSTED);
    assert.ok(selfHosted.includes("SESSION_SECRET"), "read the environment");
    assert.deepEqual(
      backendVariables(SERVER),
      selfHosted,
      "Add the variable to the backend of both docker-compose-localDb.yml and docker-compose-server.yml",
    );
  },
);
