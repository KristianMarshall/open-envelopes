// The hosted households' admin page (scripts/householdsAdmin.mjs): who gets in,
// which households it lists, and what its buttons do and in which order
// (scripts/households.mjs), with a stand-in for Portainer. The backend's image doesn't have the script, so these run in a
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
let portainer; // the stand-in's stacks, what it was asked, and how a command ends (run)
let sites; // name: what its address answers

/** Answers for Portainer, the households' addresses and GitHub; only the page's own server is real */
async function standIn(url, options = {}) {
  const { hostname, pathname } = new URL(url);
  if (hostname === "127.0.0.1") return realFetch(url, options);
  if (hostname === "raw.githubusercontent.com")
    return Response.json({ version: pathname.includes("/release/") ? "2.0.1" : "2.0.0" });
  if (hostname !== "portainer.test") {
    let site = sites[hostname.split(".")[0]];
    if (Array.isArray(site)) site = site.shift(); // one answer after another
    if (site instanceof Error) throw site;
    return typeof site === "number" ? new Response("", { status: site }) : Response.json(site);
  }
  const body = options.body && JSON.parse(options.body);
  if (pathname === "/api/stacks") return Response.json(portainer.stacks);
  if (pathname === "/api/gitops/sources") return Response.json([{ id: 7, url: "the repository" }]);
  if (/^\/api\/stacks\/\d+$/.test(pathname))
    return Response.json(portainer.stacks.find((each) => each.Id === Number(pathname.split("/").at(-1))));
  if (pathname.endsWith("/repository")) {
    portainer.asked.push({ create: body });
    portainer.stacks.push(stack(body.name, body.additionalFiles, { Id: 99, Env: body.env }));
    return Response.json({ Id: 99 });
  }
  if (pathname.endsWith("/redeploy")) {
    portainer.asked.push({ redeploy: Number(pathname.split("/")[3]), env: body.env });
    return Response.json({});
  }
  if (pathname.endsWith("/exec")) {
    const container = pathname.split("/").at(-2);
    portainer.asked.push({ container, command: body.Cmd.join(" "), env: body.Env });
    portainer.last = await portainer.run(container, body);
    return Response.json({ Id: "e1" });
  }
  if (pathname.endsWith("/logs")) {
    const name = pathname.split("/").at(-2).replace(/^budget-(.*)-frontend-1$/, "$1");
    return new Response(portainer.logs[name]?.() ?? "");
  }
  if (pathname.endsWith("/start")) return new Response(portainer.last.output);
  return Response.json({ ExitCode: portainer.last.exitCode });
}

const BACKED_UP = { output: "Backed up to budget-2026-12-28-0900.sql.gz (3 kept).\r\n", exitCode: 0 };

const stack = (Name, AdditionalFiles, more) => ({
  Id: 1,
  Name,
  AdditionalFiles,
  Status: 1,
  EndpointId: 3,
  GitConfig: { ConfigHash: "abc", URL: "the repository" },
  Env: [
    { name: "MYSQL_PASSWORD", value: "a secret" },
    { name: "SETUP_CODE", value: "OLD-CODE" },
    { name: "ASSISTANT_API_KEY", value: "the shared key" },
  ],
  ...more,
});

beforeEach(async () => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), "admin-"));
  portainer = {
    stacks: [
      stack("envelope-budget", []),
      stack("households-db", null),
      stack("budget-smith", FILES, { Id: 11 }),
      stack("budget-jones", FILES, { Id: 12 }),
    ],
    // The database's container is only asked about a new household's
    run: (container) => (container === "households-db-mysql-1" ? { output: "0\r\n", exitCode: 0 } : BACKED_UP),
    asked: [],
    logs: {}, // name: what its web server logged in the last minutes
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
    BACKUP_ROOT: "/server/backups",
    TEST_HOUSEHOLD: "smith",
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

/** Waits until the running job ends, and returns it */
async function jobsEnd(cookie) {
  while (true) {
    const { job } = (await call("GET", "/api/job", { cookie })).body;
    if (job.state !== "running") return job;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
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
  assert.equal((await call("GET", "/api/job")).status, 401);
  assert.equal((await call("GET", "/api/usage")).status, 401);
  for (const route of ["backup", "update", "update-all", "update-page", "end-wait", "invite"])
    assert.equal((await call("POST", `/api/${route}`, { body: { name: "smith" } })).status, 401);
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

test("asks once more before it calls a household down", { skip }, async () => {
  const lost = new TypeError("fetch failed", { cause: new Error("getaddrinfo EAI_AGAIN") });
  sites = { smith: [lost, { open: false }], jones: lost };
  const { body } = await call("GET", "/api/households", { cookie: await signIn() });
  const [jones, smith] = body.households;
  assert.equal(smith.state, "up");
  assert.equal(jones.state, "down");
  assert.deepEqual(jones.problems, ["Its address doesn't answer (getaddrinfo EAI_AGAIN)"]);
});

test("backs up a household in its own backup container", { skip }, async () => {
  const cookie = await signIn();
  assert.equal((await call("POST", "/api/backup", { cookie, body: { name: "smith" } })).status, 200);
  const job = await jobsEnd(cookie);
  assert.equal(job.state, "done");
  assert.equal(job.household, "smith");
  assert.equal(job.message, "Backed up to budget-2026-12-28-0900.sql.gz (3 kept).");
  assert.deepEqual(portainer.asked, [{ container: "budget-smith-backup-1", command: "backup.sh now", env: [] }]);
});

test("a failed backup says why", { skip }, async () => {
  portainer.run = () => ({ output: "The backup failed: no space left", exitCode: 1 });
  const cookie = await signIn();
  await call("POST", "/api/backup", { cookie, body: { name: "smith" } });
  const job = await jobsEnd(cookie);
  assert.equal(job.state, "failed");
  assert.equal(job.message, "The backup failed: no space left");
});

test("only a household can be backed up or updated", { skip }, async () => {
  const cookie = await signIn();
  for (const route of ["backup", "update"])
    for (const name of ["envelope-budget", "db", "../smith", "", undefined, ["smith"]])
      assert.equal((await call("POST", `/api/${route}`, { cookie, body: { name } })).status, 404);
  assert.deepEqual(portainer.asked, []);
});

test("one job at a time, which every device sees", { skip }, async () => {
  const cookie = await signIn();
  let finish;
  portainer.run = () =>
    new Promise((resolve) => {
      finish = () => resolve(BACKED_UP);
    });
  await call("POST", "/api/backup", { cookie, body: { name: "smith" } });
  assert.equal((await call("GET", "/api/households", { cookie: await signIn() })).body.job.title, "Backing up smith");
  for (const [route, name] of [["backup", "jones"], ["update", "jones"], ["update-all"], ["invite", "brown"]])
    assert.equal((await call("POST", `/api/${route}`, { cookie, body: { name } })).status, 409);
  while (!finish) await new Promise((resolve) => setTimeout(resolve, 5));
  finish();
  assert.equal((await jobsEnd(cookie)).state, "done");
  assert.equal((await call("POST", "/api/backup", { cookie, body: { name: "jones" } })).status, 200);
  while (portainer.asked.length < 2) await new Promise((resolve) => setTimeout(resolve, 5));
  finish();
  await jobsEnd(cookie);
});

test("updates a household after a backup, with the variables it had", { skip }, async () => {
  const cookie = await signIn();
  await call("POST", "/api/update", { cookie, body: { name: "smith" } });
  assert.equal((await jobsEnd(cookie)).state, "done");
  assert.deepEqual(portainer.asked, [
    { container: "budget-smith-backup-1", command: "backup.sh now before-update", env: [] },
    { redeploy: 11, env: portainer.stacks[2].Env },
  ]);
});

test("doesn't update a household when its backup fails", { skip }, async () => {
  portainer.run = () => ({ output: "The backup failed", exitCode: 1 });
  const cookie = await signIn();
  await call("POST", "/api/update", { cookie, body: { name: "smith" } });
  assert.equal((await jobsEnd(cookie)).state, "failed");
  assert.ok(!portainer.asked.some((each) => each.redeploy));
});

test("updates all with the test household first, and stops at the first that fails", { skip }, async () => {
  const cookie = await signIn();
  await call("POST", "/api/update-all", { cookie, body: {} });
  assert.equal((await jobsEnd(cookie)).state, "done");
  assert.deepEqual(portainer.asked.filter((each) => each.redeploy).map((each) => each.redeploy), [11, 12]);

  portainer.asked = [];
  portainer.run = () => ({ output: "The backup failed", exitCode: 1 });
  await call("POST", "/api/update-all", { cookie, body: {} });
  assert.equal((await jobsEnd(cookie)).state, "failed");
  assert.deepEqual(portainer.asked.map((each) => each.container), ["budget-smith-backup-1"]);
});

// Docker's 8 bytes come before each line
const logged = (request) => `\x01\0\0\0\0\0\0\x42172.18.0.2 - - [29/Dec/2026:15:40:01 +0000] "${request} HTTP/1.1" 200 5 "-" "-" "-"\n`;

/** Waits until the running job waits for a household to be quiet */
async function jobWaits(cookie) {
  while (!(await call("GET", "/api/job", { cookie })).body.job.waiting) await new Promise((resolve) => setTimeout(resolve, 5));
}
const updated = () => portainer.asked.filter((each) => each.redeploy).map((each) => each.redeploy);

test("an update waits while someone uses the household, until told to go on or to cancel", { skip }, async () => {
  portainer.logs.smith = () => logged("GET /assets/a.js") + logged("PATCH /api/transactions/4");
  const cookie = await signIn();
  await call("POST", "/api/update", { cookie, body: { name: "smith" } });
  await jobWaits(cookie);
  assert.deepEqual(portainer.asked, []);
  assert.equal((await call("POST", "/api/end-wait", { cookie, body: { what: "maybe" } })).status, 400);
  await call("POST", "/api/end-wait", { cookie, body: { what: "cancel" } });
  const job = await jobsEnd(cookie);
  assert.equal(job.state, "failed");
  assert.match(job.message, /^Cancelled/);
  assert.deepEqual(portainer.asked, []);

  await call("POST", "/api/update", { cookie, body: { name: "smith" } });
  await jobWaits(cookie);
  await call("POST", "/api/end-wait", { cookie, body: { what: "now" } });
  assert.equal((await jobsEnd(cookie)).state, "done");
  assert.deepEqual(updated(), [11]);
  assert.equal((await call("POST", "/api/end-wait", { cookie, body: { what: "now" } })).status, 409);
});

test("an app that is only open, and one whose log can't be read, don't hold up an update", { skip }, async () => {
  portainer.logs.smith = () => logged("GET /") + logged("GET /api/events?tabId=1") + logged("GET /api/register/open");
  portainer.logs.jones = () => {
    throw new TypeError("fetch failed");
  };
  const cookie = await signIn();
  await call("POST", "/api/update-all", { cookie, body: {} });
  assert.equal((await jobsEnd(cookie)).state, "done");
  assert.deepEqual(updated(), [11, 12]);
});

test("updates the quiet households while a busy one waits", { skip }, async () => {
  portainer.stacks.push(stack("budget-adams", FILES, { Id: 13 }));
  sites.adams = { open: false };
  portainer.logs.adams = () => logged("POST /api/transactions");
  const cookie = await signIn();
  await call("POST", "/api/update-all", { cookie, body: {} });
  await jobWaits(cookie);
  assert.deepEqual(updated(), [11, 12]);
  await call("POST", "/api/end-wait", { cookie, body: { what: "now" } });
  await jobsEnd(cookie);
  assert.deepEqual(updated(), [11, 12, 13]);
});

test("updates its own stack, with the variables it had, and no household's", { skip }, async () => {
  const cookie = await signIn();
  await call("POST", "/api/update-page", { cookie });
  assert.match((await jobsEnd(cookie)).message, /No stack in Portainer/);
  assert.equal((await call("GET", "/api/households", { cookie })).body.own, undefined);

  const own = stack("admin", [], { Id: 20, EntryPoint: "docker-compose-households-admin.yml" });
  portainer.stacks.push(own);
  const { body } = await call("GET", "/api/households", { cookie });
  assert.deepEqual(body.own, { version: "2.0.0", canUpdate: true });
  assert.equal(body.households.length, 2);
  await call("POST", "/api/update-page", { cookie });
  assert.equal((await jobsEnd(cookie)).state, "done");
  assert.deepEqual(portainer.asked, [{ redeploy: 20, env: own.Env }]);

  // Portainer keeps the page that runs when it can't build the new one
  own.Status = 4;
  await call("POST", "/api/update-page", { cookie });
  assert.match((await jobsEnd(cookie)).message, /couldn't start admin/);
});

test("doesn't replace itself while a job runs", { skip }, async () => {
  let end;
  portainer.run = () => new Promise((resolve) => (end = () => resolve(BACKED_UP)));
  const cookie = await signIn();
  await call("POST", "/api/backup", { cookie, body: { name: "smith" } });
  assert.equal((await call("POST", "/api/update-page", { cookie })).status, 409);
  while (!end) await new Promise((resolve) => setTimeout(resolve, 5));
  end();
  assert.equal((await jobsEnd(cookie)).state, "done");
});

test("invites a household: its database, then its stack, then its setup link", { skip }, async () => {
  sites["green-family"] = { open: true, needsCode: true };
  const cookie = await signIn();
  await call("POST", "/api/invite", { cookie, body: { name: "green-family" } });
  const job = await jobsEnd(cookie);
  assert.equal(job.state, "done");

  const [look, make, { create }] = portainer.asked;
  assert.equal(look.container, "households-db-mysql-1");
  assert.equal(make.container, "households-db-mysql-1");
  assert.equal(create.name, "budget-green-family");
  assert.deepEqual(create.additionalFiles, FILES);
  const variables = Object.fromEntries(create.env.map(({ name, value }) => [name, value]));
  assert.equal(variables.MYSQL_DATABASE, "budget_green_family");
  assert.equal(variables.BACKUP_DIR, "/server/backups/green-family");
  // The shared settings come from another household, its secrets don't
  assert.equal(variables.ASSISTANT_API_KEY, "the shared key");
  assert.notEqual(variables.MYSQL_PASSWORD, "a secret");
  assert.equal(job.setupLink, `https://green-family.example.com/#setup=${variables.SETUP_CODE}`);
  // No password on a command line, and rights on its own database only
  assert.ok(!make.command.includes(variables.MYSQL_PASSWORD));
  assert.match(make.env[0], /ON `budget\\_green\\_family`\.\* TO 'budget_green_family'@'%'/);
  // The code is on the page only
  const logged = [...console.log.mock.calls, ...console.error.mock.calls].flatMap((each) => each.arguments);
  assert.ok(!logged.join().includes(variables.SETUP_CODE));
});

test("inviting a household that is there already gives its link again, and changes nothing", { skip }, async () => {
  sites.jones = { open: true, needsCode: true };
  const cookie = await signIn();
  await call("POST", "/api/invite", { cookie, body: { name: "jones" } });
  assert.equal((await jobsEnd(cookie)).setupLink, "https://jones.example.com/#setup=OLD-CODE");
  await call("POST", "/api/invite", { cookie, body: { name: "smith" } });
  assert.match((await jobsEnd(cookie)).message, /already signed up/);
  assert.deepEqual(portainer.asked, []);
});

test("inviting a household whose stack failed starts it again only when it has no budget yet", { skip }, async () => {
  const smith = portainer.stacks.find((each) => each.Id === 11);
  smith.Status = 4;
  const cookie = await signIn();
  portainer.run = () => ({ output: "42\r\n", exitCode: 0 });
  await call("POST", "/api/invite", { cookie, body: { name: "smith" } });
  assert.match((await jobsEnd(cookie)).message, /Update it instead/);
  assert.ok(!portainer.asked.some((each) => each.redeploy));

  portainer.run = () => ({ output: "0\r\n", exitCode: 0 });
  await call("POST", "/api/invite", { cookie, body: { name: "smith" } });
  await jobsEnd(cookie);
  assert.ok(portainer.asked.some((each) => each.redeploy === 11));
});

test("never takes over a database with a budget in it, or tells what the database was asked", { skip }, async () => {
  const cookie = await signIn();
  portainer.run = () => ({ output: "42\r\n", exitCode: 0 });
  await call("POST", "/api/invite", { cookie, body: { name: "brown" } });
  assert.match((await jobsEnd(cookie)).message, /already holds a budget/);

  portainer.run = (_container, { Env }) =>
    Env[0].includes("SELECT") ? { output: "0", exitCode: 0 } : { output: `${Env[0]}\r\nERROR 1227 (42000) at line 1`, exitCode: 1 };
  await call("POST", "/api/invite", { cookie, body: { name: "brown" } });
  assert.equal((await jobsEnd(cookie)).message, "The database refused: ERROR 1227 (42000).");
  assert.ok(!portainer.asked.some((each) => each.create));
});

test("refuses a name that can't be a web address", { skip }, async () => {
  const cookie = await signIn();
  for (const name of ["Smith", "a'b", "-a", "www", "server", "a".repeat(31), "", undefined, ["smith"]]) {
    await call("POST", "/api/invite", { cookie, body: { name } });
    assert.match((await jobsEnd(cookie)).message, /The name is up to 30/);
  }
  assert.deepEqual(portainer.asked, []);
});

test("tells how the households that count their visits use the app", { skip }, async () => {
  const rows = [
    { name: "smith", people: 2, lastVisit: 1767000000, activeThisWeek: 1 },
    { name: "smith", date: "2026-12-28", visits: 3, people: 1 },
    { name: "smith", page: "Dashboard", visits: 3, people: 1 },
    { name: "smith", month: "thisMonth", model: "gpt-6.2-sol", input: 1e6, cachedInput: 4e5, cacheWrite: 1e5, output: 1e5, searches: 10 },
    { name: "smith", month: "thisMonth", model: "a-new-model", input: 40, cachedInput: 0, cacheWrite: 0, output: 2, searches: 0 },
    { name: "smith", kind: "server", on: "PATCH /transaction/:id", type: "ER_DATA_TOO_LONG", place: "db/db.js:1:2", version: "2.57.45", times: "3", thisWeek: "1", last: "1767000000" },
    { name: "smith", reached: "Assistant: a PDF", times: "2", thisWeek: "2", last: "1767000000" },
  ];
  for (const [Id, value] of [[11, "budget_smith"], [12, "budget_jones"]])
    portainer.stacks.find((each) => each.Id === Id).Env.push({ name: "MYSQL_DATABASE", value });
  let tables = "budget_smith.pageVisit\r\nbudget_smith.assistantUsage\r\nbudget_smith.appError\r\nbudget_smith.limitHit\r\nsomething.else";
  portainer.run = (_container, { Env }) => ({
    output: Env[0].includes("information_schema") ? tables : rows.map((each) => JSON.stringify(each)).join("\r\n"),
    exitCode: 0,
  });
  const cookie = await signIn();
  const { body } = await call("GET", "/api/usage", { cookie });
  assert.deepEqual(body.usage, {
    smith: {
      people: 2,
      lastVisit: 1767000000,
      activeThisWeek: 1,
      days: [{ date: "2026-12-28", visits: 3, people: 1 }],
      pages: [{ page: "Dashboard", visits: 3, people: 1 }],
      assistant: {
        // 0.5M x $2 + 0.4M x $0.10 + 0.1M x $2.50 + 0.1M x $10 + 10 searches at $0.014
        thisMonth: { cost: 2.43, tokens: 1100042, unpriced: ["a-new-model"] },
        lastMonth: { cost: 0, tokens: 0, unpriced: [] },
      },
      errors: [
        { kind: "server", on: "PATCH /transaction/:id", type: "ER_DATA_TOO_LONG", place: "db/db.js:1:2", version: "2.57.45", times: 3, thisWeek: 1, last: 1767000000 },
      ],
      limits: [{ reached: "Assistant: a PDF", times: 2, thisWeek: 2, last: 1767000000 }],
    },
  });
  assert.deepEqual([...new Set(portainer.asked.map((each) => each.container))], ["households-db-mysql-1"]);
  assert.ok(!portainer.asked[1].env[0].includes("budget_jones"));

  // A version that counts only the visits
  tables = "budget_smith.pageVisit";
  rows.splice(3);
  assert.equal((await call("GET", "/api/usage", { cookie })).body.usage.smith.assistant, undefined);
  assert.equal((await call("GET", "/api/usage", { cookie })).body.usage.smith.errors, undefined);

  // Before any household has the version that counts
  tables = "";
  assert.deepEqual((await call("GET", "/api/usage", { cookie })).body.usage, {});
});

test("won't start without its settings, or with a short password", { skip }, async () => {
  const { checkSettings } = await import(SCRIPT);
  assert.throws(() => checkSettings({}), /PORTAINER_URL.*ADMIN_PASSWORD/);
  const settings = { PORTAINER_URL: "x", PORTAINER_TOKEN: "x", DOMAIN: "x", BACKUP_ROOT: "x", BACKUPS_DIR: "x" };
  assert.throws(() => checkSettings({ ...settings, ADMIN_PASSWORD: "11 letters." }), /12 characters/);
});
