// The hosted households' admin page (scripts/householdsAdmin.mjs): who gets in,
// which households it lists, and what a backup may touch, with a stand-in for
// Portainer. The backend's image doesn't have the script, so these run in a
// checkout only.
const { test, mock, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const SCRIPT = path.join(__dirname, "../../scripts/householdsAdmin.mjs");
const skip = !fs.existsSync(SCRIPT) && "scripts/householdsAdmin.mjs isn't here";
const PASSWORD = "a long enough password";
const FILES = ["docker-compose-household.yml"];

const realFetch = globalThis.fetch;
let folder;
let server;
let portainer; // what the stand-in answers, and what it was asked
let sites; // name: what its address answers

/** Answers for Portainer, the households' addresses and GitHub; only the page's own server is real */
async function standIn(url, options = {}) {
  const { hostname, pathname } = new URL(url);
  if (hostname === "127.0.0.1") return realFetch(url, options);
  if (hostname === "raw.githubusercontent.com")
    return Response.json({ version: pathname.includes("/release/") ? "2.0.1" : "2.0.0" });
  if (hostname !== "portainer.test") {
    const site = sites[hostname.split(".")[0]];
    return typeof site === "number" ? new Response("", { status: site }) : Response.json(site);
  }
  portainer.asked.push(`${options.method} ${pathname}`);
  if (pathname === "/api/stacks") return Response.json(portainer.stacks);
  if (pathname.endsWith("/exec")) return Response.json({ Id: "e1" });
  if (pathname.endsWith("/start")) return new Response(await portainer.output);
  return Response.json({ ExitCode: portainer.exitCode });
}

const stack = (Name, AdditionalFiles, more) => ({
  Name,
  AdditionalFiles,
  Status: 1,
  EndpointId: 3,
  GitConfig: { ConfigHash: "abc" },
  Env: [{ name: "MYSQL_PASSWORD", value: "a secret" }],
  ...more,
});

beforeEach(async () => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "admin-"));
  portainer = {
    stacks: [
      stack("envelope-budget", []),
      stack("households-db", null),
      stack("budget-smith", FILES),
      stack("budget-jones", FILES),
    ],
    output: "Backed up to budget-2026-12-28-0900.sql.gz (3 kept).\r\n",
    exitCode: 0,
    asked: [],
  };
  sites = { smith: { open: false }, jones: { open: true } };
  mock.method(globalThis, "fetch", standIn);
  mock.method(console, "log", () => {});
  mock.method(console, "error", () => {});
  if (skip) return;
  const { makeServer } = await import(SCRIPT);
  server = makeServer({
    PORTAINER_URL: "https://portainer.test",
    PORTAINER_TOKEN: "token",
    ADMIN_PASSWORD: PASSWORD,
    DOMAIN: "example.com",
    BACKUPS_DIR: folder,
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
});
afterEach(() => {
  server?.close();
  server?.closeAllConnections();
  mock.restoreAll();
  fs.rmSync(folder, { recursive: true });
});

/** Calls the page's server the way its own page does */
async function call(method, route, { body, cookie, origin } = {}) {
  const address = `http://127.0.0.1:${server.address().port}`;
  const response = await realFetch(`${address}${route}`, {
    method,
    headers: { Origin: origin ?? address, ...(cookie && { Cookie: cookie }) },
    body: body && JSON.stringify(body),
  });
  return { status: response.status, headers: response.headers, body: await response.json() };
}

async function signIn() {
  const { headers } = await call("POST", "/api/sign-in", { body: { password: PASSWORD } });
  return headers.get("set-cookie").split(";")[0];
}

function addBackup(name, hoursOld) {
  const file = path.join(folder, name, "budget-2026-12-27-0300.sql.gz");
  fs.mkdirSync(path.dirname(file));
  fs.writeFileSync(file, "");
  const time = Date.now() / 1000 - hoursOld * 3600;
  fs.utimesSync(file, time, time);
}

test("nothing is shown or done without signing in", { skip }, async () => {
  assert.equal((await call("GET", "/api/households")).status, 401);
  assert.equal((await call("POST", "/api/backup", { body: { name: "smith" } })).status, 401);
  assert.equal((await call("GET", "/api/households", { cookie: "__Host-session=undefined" })).status, 401);
  assert.deepEqual(portainer.asked, []);
});

test("signing out ends the session", { skip }, async () => {
  const cookie = await signIn();
  assert.equal((await call("GET", "/api/households", { cookie })).status, 200);
  await call("POST", "/api/sign-out", { cookie, body: {} });
  assert.equal((await call("GET", "/api/households", { cookie })).status, 401);
});

test("after ten wrong passwords even the right one waits", { skip }, async () => {
  for (let tries = 0; tries < 10; tries++)
    assert.equal((await call("POST", "/api/sign-in", { body: { password: "wrong" } })).status, 401);
  assert.equal((await call("POST", "/api/sign-in", { body: { password: PASSWORD } })).status, 429);
});

test("another site can't sign in or start a backup", { skip }, async () => {
  const cookie = await signIn();
  const origin = "https://smith.example.com";
  assert.equal((await call("POST", "/api/backup", { cookie, origin, body: { name: "smith" } })).status, 403);
  assert.equal((await call("POST", "/api/sign-in", { origin, body: { password: PASSWORD } })).status, 403);
});

test("lists the households only, with their state, version and newest backup", { skip }, async () => {
  addBackup("smith", 2);
  addBackup("jones", 30);
  const { body } = await call("GET", "/api/households", { cookie: await signIn() });
  assert.equal(body.release, "2.0.1");
  assert.deepEqual(
    body.households.map(({ name, state, version, backupIsLate, problems }) => ({ name, state, version, backupIsLate, problems })),
    [
      { name: "jones", state: "new", version: "2.0.0", backupIsLate: true, problems: [] },
      { name: "smith", state: "up", version: "2.0.0", backupIsLate: false, problems: [] },
    ],
  );
  assert.ok(!JSON.stringify(body).includes("a secret"));
});

test("says what's wrong with a household that is down, was never backed up or failed to update", { skip }, async () => {
  portainer.stacks = [stack("budget-smith", FILES, { Status: 4 }), stack("budget-jones", FILES, { Status: 3 })];
  sites = { smith: 502, jones: 502 };
  const { body } = await call("GET", "/api/households", { cookie: await signIn() });
  const [jones, smith] = body.households;
  assert.equal(jones.state, "updating");
  assert.deepEqual(jones.problems, []);
  assert.equal(jones.newestBackup, undefined);
  assert.equal(jones.backupIsLate, true);
  assert.equal(smith.state, "down");
  assert.deepEqual(smith.problems, [
    "Its address answers 502",
    "Its last update failed: see its stack in Portainer",
  ]);
});

test("backs up a household in its own backup container", { skip }, async () => {
  const { status, body } = await call("POST", "/api/backup", { cookie: await signIn(), body: { name: "smith" } });
  assert.equal(status, 200);
  assert.equal(body.message, "Backed up to budget-2026-12-28-0900.sql.gz (3 kept).");
  assert.ok(portainer.asked.includes("POST /api/endpoints/3/docker/containers/budget-smith-backup-1/exec"));
});

test("a failed backup says why", { skip }, async () => {
  portainer.exitCode = 1;
  portainer.output = "The backup failed: no space left";
  const { status, body } = await call("POST", "/api/backup", { cookie: await signIn(), body: { name: "smith" } });
  assert.equal(status, 502);
  assert.equal(body.error, "The backup failed: no space left");
});

test("only a household can be backed up", { skip }, async () => {
  const cookie = await signIn();
  for (const name of ["envelope-budget", "db", "../smith", "", undefined, ["smith"]])
    assert.equal((await call("POST", "/api/backup", { cookie, body: { name } })).status, 404);
  assert.ok(!portainer.asked.some((each) => each.includes("exec")));
});

test("one backup at a time", { skip }, async () => {
  const cookie = await signIn();
  let finish;
  portainer.output = new Promise((resolve) => {
    finish = resolve;
  });
  const first = call("POST", "/api/backup", { cookie, body: { name: "smith" } });
  while (!portainer.asked.some((each) => each.endsWith("/start"))) await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal((await call("GET", "/api/households", { cookie })).body.backingUp, "smith");
  assert.equal((await call("POST", "/api/backup", { cookie, body: { name: "jones" } })).status, 409);
  finish("Backed up.");
  assert.equal((await first).status, 200);
  assert.equal((await call("POST", "/api/backup", { cookie, body: { name: "jones" } })).status, 200);
});

test("won't start without its settings, or with a short password", { skip }, async () => {
  const { checkSettings } = await import(SCRIPT);
  assert.throws(() => checkSettings({}), /PORTAINER_URL.*ADMIN_PASSWORD/);
  const settings = { PORTAINER_URL: "x", PORTAINER_TOKEN: "x", DOMAIN: "x", BACKUPS_DIR: "x" };
  assert.throws(() => checkSettings({ ...settings, ADMIN_PASSWORD: "11 letters." }), /12 characters/);
});
