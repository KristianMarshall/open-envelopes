// The hosted households on the home server (docs/ops/hosting-households.md):
//
//   node scripts/households.mjs invite smith aunt@example.com
//     Makes the household's database, user, secrets and Portainer stack, waits
//     until https://smith.<DOMAIN> asks for its setup code, and opens the
//     invitation in Gmail, ready to send. If it stops halfway, run it again: it
//     goes on with what's missing.
//
//   node scripts/households.mjs update [name ...]
//     Backs up the named households, or all of them, and updates them to the
//     newest `release` and to the shared settings in server.env, one at a time.
//     It stops at the first that fails.
//
// Run it on a computer with Node that reaches Portainer. The settings come from
// households/server.env. A household's own settings and secrets are kept in its
// stack in Portainer, nowhere else. It never deletes anything.
//
// The admin page (scripts/householdsAdmin.mjs) uses the same functions.
import { spawn } from "node:child_process";
import { randomBytes, randomInt } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseEnv } from "node:util";

const SETTINGS = path.join(import.meta.dirname, "../households/server.env");
const BRANCH = "refs/heads/release";
// A first build takes several minutes
const TIMEOUT_MINUTES = 30;
// Portainer's numbers for a stack
export const DEPLOYING = 3;
export const FAILED = 4;
const DATABASE_STACK = "households-db";
// How far back the admin page shows the usage
const USAGE_DAYS = 30;
// Only a household's stack has it, so it tells them from prod's and dev's
const HOUSEHOLD_FILE = "docker-compose-household.yml";

const REQUIRED = [
  "MYSQL_HOST",
  "MYSQL_PORT",
  "PORTAINER_URL",
  "PORTAINER_TOKEN",
  "DOMAIN",
  "BACKUP_ROOT",
];
// The same for every household, so changing one in server.env and running
// `update` changes it everywhere
const SHARED = [
  "MYSQL_HOST",
  "MYSQL_PORT",
  "VITE_MUI_LICENSE_KEY",
  "FEEDBACK_GITHUB_APP_ID",
  "FEEDBACK_GITHUB_KEY",
  "ASSISTANT_PROVIDER",
  "ASSISTANT_MODEL",
  "ASSISTANT_BASE_URL",
  "ASSISTANT_API_KEY",
  "ANTHROPIC_API_KEY",
];

/** Ends the script with a message, without a stack trace */
export class Stop extends Error {}

function readSettings() {
  if (!existsSync(SETTINGS))
    throw new Stop("Copy households/server.env.example to households/server.env and fill it in first.");
  const settings = parseEnv(readFileSync(SETTINGS, "utf8"));
  const missing = REQUIRED.filter((key) => !settings[key]);
  if (missing.length) throw new Stop(`Empty in households/server.env: ${missing.join(", ")}`);
  return settings;
}

/** The shared settings among some variables; one that's missing is empty */
export const sharedSettings = (variables) => Object.fromEntries(SHARED.map((key) => [key, variables[key] ?? ""]));

/** Like setup_code in env.sh, e.g. K7QM-3XPD-9TWA: no look-alikes, about 60 bits */
function setupCode() {
  const letters = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const group = () => Array.from({ length: 4 }, () => letters[randomInt(letters.length)]).join("");
  return [group(), group(), group()].join("-");
}

/** A new household's own variables */
function newVariables(settings, name) {
  const address = addressOf(settings, name);
  // The database and its user have the same name
  const database = `budget_${name.replaceAll("-", "_")}`;
  return {
    NODE_ENV: "production",
    CORS_ORIGIN: address,
    PUBLIC_URL: address,
    BACKEND_PORT: "3003",
    TRUST_PROXY_HOPS: "2",
    MYSQL_USER: database,
    MYSQL_PASSWORD: randomBytes(24).toString("hex"),
    MYSQL_DATABASE: database,
    SESSION_SECRET: randomBytes(32).toString("hex"),
    SETUP_CODE: setupCode(),
    ASSISTANT_SECRET_KEY: randomBytes(32).toString("base64"),
    BACKUP_DIR: `${settings.BACKUP_ROOT}/${name}`,
  };
}

/** Calls Portainer's API and returns its answer as text */
export async function portainerText(settings, method, route, body) {
  const url = `${settings.PORTAINER_URL.replace(/\/+$/, "")}/api${route}`;
  let response;
  try {
    response = await fetch(url, {
      method,
      headers: { "X-API-Key": settings.PORTAINER_TOKEN, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
    });
  } catch (error) {
    throw new Stop(`Can't reach Portainer at ${settings.PORTAINER_URL}: ${error.cause?.message ?? error.message}`);
  }
  const text = await response.text();
  if (!response.ok) throw new Stop(`Portainer refused ${method} ${route} (${response.status}): ${text}`);
  return text;
}

/** Calls Portainer's API and returns its JSON answer */
export const portainer = async (...call) => JSON.parse(await portainerText(...call));

/**
 * Runs a command in a container, through Portainer, which passes on Docker's
 * own API. Returns what it printed and its exit code.
 */
async function runInContainer(settings, stack, service, command, env = []) {
  const container = `${stack.Name}-${service}-1`;
  const docker = `/endpoints/${stack.EndpointId}/docker`;
  // A terminal (Tty) gives plain text; without one Docker mixes in binary headers
  const { Id } = await portainer(settings, "POST", `${docker}/containers/${container}/exec`, {
    Cmd: command,
    Env: env,
    Tty: true,
    AttachStdout: true,
    AttachStderr: true,
  });
  // Answers once the command has ended
  const output = await portainerText(settings, "POST", `${docker}/exec/${Id}/start`, { Detach: false, Tty: true });
  const { ExitCode } = await portainer(settings, "GET", `${docker}/exec/${Id}/json`);
  return { output: output.trim(), exitCode: ExitCode };
}

const stackName = (name) => `budget-${name}`;
export const addressOf = (settings, name) => `https://${name}.${settings.DOMAIN}`;

/** The hosted households in Portainer, by name: [{ name, stack }] */
export async function findHouseholds(settings) {
  const stacks = await portainer(settings, "GET", "/stacks");
  return stacks
    .filter((stack) => stack.AdditionalFiles?.includes(HOUSEHOLD_FILE) && stack.Name.startsWith(stackName("")))
    .map((stack) => ({ name: stack.Name.slice(stackName("").length), stack }))
    .toSorted((a, b) => a.name.localeCompare(b.name));
}

/** Backs up a household now; returns what backup.sh said. A label is part of the file's name. */
export async function backUp(settings, { stack }, label) {
  const command = ["backup.sh", "now", ...(label ? [label] : [])];
  const { output, exitCode } = await runInContainer(settings, stack, "backup", command);
  if (exitCode !== 0) throw new Stop(output || `The backup failed (exit code ${exitCode}).`);
  return output;
}

/** A stack's variables as an object, and back in Portainer's form */
export const variablesOf = (stack) => Object.fromEntries(stack.Env.map(({ name, value }) => [name, value]));
const stackEnv = (variables) => Object.entries(variables).map(([name, value]) => ({ name, value }));

/** Runs SQL as root in the database's own container, and returns what it answers */
async function sql(settings, databaseStack, statements) {
  const { output, exitCode } = await runInContainer(
    settings,
    databaseStack,
    "mysql",
    // In the environment, so no password is on a command line
    ["sh", "-c", 'printf %s "$SQL" | MYSQL_PWD="$MARIADB_ROOT_PASSWORD" mariadb -N -uroot'],
    [`SQL=${statements}`],
  );
  // The client repeats the statement, password included, so only the error's number is told
  if (exitCode !== 0) throw new Stop(`The database refused: ${/ERROR \d+ \(\w+\)/.exec(output)?.[0] ?? "no reason given"}.`);
  return output;
}

/** Whether a household's database has tables, so perhaps a budget */
async function holdsBudget(settings, databaseStack, { MYSQL_DATABASE: database }) {
  const query = `SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = '${database}';`;
  return (await sql(settings, databaseStack, query)) !== "0";
}

/** What the admin page shows of one household's page visits (docs/code/usage.md), a JSON row each */
const usageQuery = (name, database) => {
  const lately = `FROM \`${database}\`.pageVisit WHERE visitDate > CURDATE() - INTERVAL ${USAGE_DAYS} DAY`;
  return `
    SELECT JSON_OBJECT('name', '${name}', 'people', (SELECT COUNT(*) FROM \`${database}\`.user),
      'lastVisit', (SELECT UNIX_TIMESTAMP(MAX(lastVisitAt)) FROM \`${database}\`.pageVisit),
      'activeThisWeek', COUNT(DISTINCT IF(visitDate > CURDATE() - INTERVAL 7 DAY, userID, NULL))) ${lately};
    SELECT JSON_OBJECT('name', '${name}', 'date', visitDate, 'visits', SUM(visits), 'people', COUNT(DISTINCT userID))
      ${lately} GROUP BY visitDate ORDER BY visitDate;
    SELECT JSON_OBJECT('name', '${name}', 'page', page, 'visits', SUM(visits), 'people', COUNT(DISTINCT userID))
      ${lately} GROUP BY page ORDER BY SUM(visits) DESC, page;`;
};

/**
 * What the shared key's models cost, in dollars per million tokens, and per web
 * search (docs/code/usage.md says where from). A model that isn't here shows its
 * tokens only.
 */
const MODEL_PRICES = {
  "gpt-6.2-sol": { input: 2, cachedInput: 0.1, cacheWrite: 2.5, output: 10, search: 0.014 },
};

/** What one model's month cost, or null without its prices. The input counts the cached tokens too. */
export function costOf({ model, input, cachedInput, cacheWrite, output, searches }) {
  const prices = MODEL_PRICES[model];
  if (!prices) return null;
  const tokens =
    (input - cachedInput - cacheWrite) * prices.input +
    cachedInput * prices.cachedInput +
    cacheWrite * prices.cacheWrite +
    output * prices.output;
  return tokens / 1e6 + searches * prices.search;
}

/** One month of a household's models, added up */
const monthTotal = (models) => ({
  cost: models.reduce((sum, each) => sum + (costOf(each) ?? 0), 0),
  tokens: models.reduce((sum, { input, output }) => sum + input + output, 0),
  unpriced: models.filter((each) => costOf(each) === null).map(({ model }) => model),
});

/** What a household's assistant used on the shared key this month and last (UTC), a JSON row per model */
const assistantQuery = (name, database) => `
    SELECT JSON_OBJECT('name', '${name}', 'month', IF(usageMonth > UTC_DATE() - INTERVAL DAYOFMONTH(UTC_DATE()) DAY, 'thisMonth', 'lastMonth'),
      'model', model, 'input', input, 'cachedInput', cachedInput, 'cacheWrite', cacheWrite, 'output', output, 'searches', searches)
      FROM \`${database}\`.assistantUsage WHERE usageMonth >= DATE_FORMAT(UTC_DATE() - INTERVAL 1 MONTH, '%Y-%m-01');`;

/** What broke in a household lately, a JSON row per error, the newest first */
const errorQuery = (name, database) => `
    SELECT JSON_OBJECT('name', '${name}', 'kind', kind, 'on', page, 'type', type, 'place', place, 'version', version,
      'times', SUM(times), 'thisWeek', SUM(IF(errorDate > CURDATE() - INTERVAL 7 DAY, times, 0)), 'last', UNIX_TIMESTAMP(MAX(lastErrorAt)))
      FROM \`${database}\`.appError WHERE errorDate > CURDATE() - INTERVAL ${USAGE_DAYS} DAY
      GROUP BY kind, page, type, place, version ORDER BY MAX(lastErrorAt) DESC;`;

/** The app's limits a household ran into lately, a JSON row per limit, the most often first */
const limitQuery = (name, database) => `
    SELECT JSON_OBJECT('name', '${name}', 'reached', reached, 'times', SUM(times),
      'thisWeek', SUM(IF(hitDate > CURDATE() - INTERVAL 7 DAY, times, 0)), 'last', UNIX_TIMESTAMP(MAX(lastHitAt)))
      FROM \`${database}\`.limitHit WHERE hitDate > CURDATE() - INTERVAL ${USAGE_DAYS} DAY
      GROUP BY reached ORDER BY SUM(times) DESC;`;

/**
 * How the households use the app, by name: { people, activeThisWeek, lastVisit
 * (in seconds, null for never), days: [{ date, visits, people }], pages:
 * [{ page, visits, people }], assistant: { thisMonth, lastMonth } }, each month
 * { cost, tokens, unpriced: [model] }, errors: [{ kind, on, type, place,
 * version, times, thisWeek, last }], limits: [{ reached, times, thisWeek,
 * last }] }. One whose version doesn't count yet is left out, and so are the
 * assistant, the errors and the limits where only those aren't counted yet.
 */
export async function readUsage(settings) {
  const stacks = await portainer(settings, "GET", "/stacks");
  const databaseStack = stacks.find((each) => each.Name === DATABASE_STACK);
  const households = (await findHouseholds(settings)).map(({ name, stack }) => [name, variablesOf(stack).MYSQL_DATABASE]);
  if (!databaseStack || !households.length) return {};

  const tables = await sql(
    settings,
    databaseStack,
    "SELECT CONCAT(table_schema, '.', table_name) FROM information_schema.tables WHERE table_name IN ('pageVisit', 'assistantUsage', 'appError', 'limitHit');",
  );
  const counting = new Set(tables.split(/\s+/));
  const having = (table) => households.filter(([, database]) => counting.has(`${database}.${table}`));
  const visits = having("pageVisit");
  const assistants = having("assistantUsage");
  const errors = having("appError");
  const limits = having("limitHit");
  if (!visits.length) return {};
  // A household's own row comes before its days, pages, models, errors and limits
  const queries = [
    ...visits.map((each) => usageQuery(...each)),
    ...assistants.map((each) => assistantQuery(...each)),
    ...errors.map((each) => errorQuery(...each)),
    ...limits.map((each) => limitQuery(...each)),
  ];

  const usage = {};
  const months = Object.fromEntries(assistants.map(([name]) => [name, { thisMonth: [], lastMonth: [] }]));
  const broken = Object.fromEntries(errors.map(([name]) => [name, []]));
  const reached = Object.fromEntries(limits.map(([name]) => [name, []]));
  // MariaDB writes these numbers as text
  const counted = (row) => ({ ...row, times: +row.times, thisWeek: +row.thisWeek, last: +row.last });
  for (const line of (await sql(settings, databaseStack, queries.join(""))).split(/\r?\n/)) {
    const { name, ...row } = JSON.parse(line);
    if (row.date) usage[name].days.push(row);
    else if (row.page) usage[name].pages.push(row);
    else if (row.model) months[name][row.month].push(row);
    else if (row.kind) broken[name].push(counted(row));
    else if (row.reached) reached[name].push(counted(row));
    else usage[name] = { ...row, days: [], pages: [] };
  }
  for (const [name, { thisMonth, lastMonth }] of Object.entries(months))
    usage[name].assistant = { thisMonth: monthTotal(thisMonth), lastMonth: monthTotal(lastMonth) };
  for (const [name, rows] of Object.entries(broken)) usage[name].errors = rows;
  for (const [name, rows] of Object.entries(reached)) usage[name].limits = rows;
  return usage;
}

// What an open app, this script and the admin page ask without anyone doing something
const NOT_USE = ["/api/events", "/api/register/open", "/api/health"];

/**
 * Whether someone did something in a household since a time (in ms): opened a
 * page or saved a change. An app that is only left open asks the server
 * nothing, so the requests in its web server's log tell.
 */
export async function wasUsed(settings, { stack }, since) {
  const container = `${stack.Name}-frontend-1`;
  const log = await portainerText(
    settings,
    "GET",
    `/endpoints/${stack.EndpointId}/docker/containers/${container}/logs?stdout=1&since=${Math.floor(since / 1000)}`,
  );
  // nginx's lines have "GET /api/user?id=1 HTTP/1.1" in them
  return [...log.matchAll(/"[A-Z]+ (\/api\/[^ ?"]*)/g)].some(([, path]) => !NOT_USE.includes(path));
}

/** Makes the household's database and its user, or finishes one that was left without tables */
async function makeDatabase(settings, databaseStack, variables) {
  const { MYSQL_DATABASE: database, MYSQL_PASSWORD: password } = variables;
  if (await holdsBudget(settings, databaseStack, variables))
    throw new Stop(`${database} already holds a budget, but its stack isn't in Portainer. Nothing was changed.`);
  // Every right on its own database only: a restore drops and recreates it. An
  // underscore in GRANT matches any character unless escaped.
  await sql(
    settings,
    databaseStack,
    `CREATE USER IF NOT EXISTS '${database}'@'%' IDENTIFIED BY '${password}';
     ALTER USER '${database}'@'%' IDENTIFIED BY '${password}';
     GRANT ALL PRIVILEGES ON \`${database.replaceAll("_", "\\_")}\`.* TO '${database}'@'%';
     CREATE DATABASE IF NOT EXISTS \`${database}\`;`,
  );
}

/** Waits until Portainer has built and started the stack */
export async function waitForStack(settings, id) {
  const deadline = Date.now() + TIMEOUT_MINUTES * 60_000;
  while (Date.now() < deadline) {
    const stack = await portainer(settings, "GET", `/stacks/${id}`);
    if (stack.Status === FAILED) {
      const reason = stack.DeploymentStatus?.findLast((step) => step.Message)?.Message;
      throw new Stop(`Portainer couldn't start ${stack.Name}: ${reason ?? "see the stack in Portainer"}`);
    }
    if (stack.Status !== DEPLOYING) return;
    await sleep(5000);
  }
  throw new Stop(`Portainer was still working after ${TIMEOUT_MINUTES} minutes. Look at the stack there, then run this again.`);
}

/** Makes the household's stack, on the same server and from the same repository as the database's */
async function createStack(settings, databaseStack, name, variables) {
  // Portainer keeps one source per repository and refuses a second one
  const sources = await portainer(settings, "GET", "/gitops/sources");
  const source = sources.find((each) => each.url === databaseStack.GitConfig?.URL);
  if (!source) throw new Stop(`The ${DATABASE_STACK} stack in Portainer isn't made from the Git repository.`);
  const { Id } = await portainer(
    settings,
    "POST",
    `/stacks/create/standalone/repository?endpointId=${databaseStack.EndpointId}`,
    {
      name: stackName(name),
      sourceID: source.id,
      repositoryReferenceName: BRANCH,
      composeFile: "docker-compose-server.yml",
      additionalFiles: [HOUSEHOLD_FILE],
      env: stackEnv(variables),
    },
  );
  return Id;
}

/** Has Portainer fetch the newest `release`, build it and restart the stack */
export async function redeployStack(settings, stack, variables) {
  await portainer(settings, "PUT", `/stacks/${stack.Id}/git/redeploy?endpointId=${stack.EndpointId}`, {
    repositoryReferenceName: BRANCH,
    env: stackEnv(variables),
  });
}

/** GET /api/register/open at the household's address, once the app answers there */
async function waitForSite(address) {
  const deadline = Date.now() + 5 * 60_000;
  let problem;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${address}/api/register/open`, { signal: AbortSignal.timeout(10_000) });
      if (response.ok) return await response.json();
      problem = `it answers ${response.status}`;
    } catch (error) {
      problem = error.cause?.message ?? error.message;
    }
    await sleep(5000);
  }
  throw new Stop(`The stack runs, but ${address} doesn't open (${problem}). Check SWAG, then run this again.`);
}

/** The invitation, as a link that opens it in Gmail */
function gmailLink(settings, email, setupLink) {
  const assistant = settings.ASSISTANT_PROVIDER
    ? "\n- There's an AI assistant, already set up and on me. What you ask it, and the parts of your budget it needs to answer, go to the AI company behind it."
    : "";
  const body = `Hi!

Your Open Envelopes budget is ready to try. Open this link to set it up:

${setupLink}

It only works until the first person signs up. After that, invite anyone else in your home from Settings > Users.

A few things to know first:

- It's free until at least March 31, 2027. I don't need your card. I'll tell you at least a month before it would cost anything, and you can decide then.
- You can take your budget with you. In Settings > Backups, set a passphrase and write it down. Then you can download a copy at any time.
- This is a test, running on my server at home. It may be down now and then. It's backed up every night, and once you've set that passphrase your phone or computer keeps a copy too.
- I look after the server, so I could technically see your budget. I'd only look to fix something or if you ask me to.${assistant}
- There's no bank connection yet. You type purchases in, or import a file from your bank.

Try setting it up without my help, and tell me where you got stuck. That's the most useful thing you can do for me.`;
  const fields = { view: "cm", to: email, su: "Your Open Envelopes budget is ready", body };
  const query = Object.entries(fields).map(([key, value]) => `${key}=${encodeURIComponent(value)}`);
  // encodeURIComponent leaves ' alone, where a terminal can end the link
  return `https://mail.google.com/mail/?${query.join("&")}`.replaceAll("'", "%27");
}

/** Opens a link in the browser, if this computer can */
function openInBrowser(link) {
  const openers = { darwin: ["open"], win32: ["rundll32", "url.dll,FileProtocolHandler"] };
  const [command, ...args] = openers[process.platform] ?? ["xdg-open"];
  spawn(command, [...args, link], { stdio: "ignore", detached: true })
    .on("error", () => {}) // the link is printed too
    .unref();
}

/**
 * Sets up a new household, or goes on with one that stopped halfway, and
 * returns the link its first person signs up with. `say` gets each step.
 */
export async function setUpHousehold(settings, shared, name, say) {
  // Part of the web address, the stack's name and the database's name.
  // `www` is the website's and `demo` the public demo's.
  if (typeof name !== "string" || !/^[a-z]([a-z0-9-]{0,28}[a-z0-9])?$/.test(name) || ["www", "server", "demo"].includes(name))
    throw new Stop("The name is up to 30 small letters, digits and dashes, starting with a letter (not www, server or demo).");

  const stacks = await portainer(settings, "GET", "/stacks");
  const databaseStack = stacks.find((each) => each.Name === DATABASE_STACK);
  if (!databaseStack) throw new Stop(`There is no stack called ${DATABASE_STACK} in Portainer. Make it first.`);

  const stack = stacks.find((each) => each.Name === stackName(name));
  const variables = stack ? variablesOf(stack) : { ...newVariables(settings, name), ...shared };
  let id = stack?.Id;
  if (!stack) {
    say("Making the database...");
    await makeDatabase(settings, databaseStack, variables);
    id = await createStack(settings, databaseStack, name, variables);
  } else if (stack.Status === FAILED) {
    // Someone may live there, and only an update makes a backup first
    if (await holdsBudget(settings, databaseStack, variables))
      throw new Stop(`${name} was set up before, and its last update failed. Update it instead, which backs it up first.`);
    await redeployStack(settings, stack, variables);
  }
  say("Waiting for Portainer to build and start it, which can take several minutes...");
  await waitForStack(settings, id);

  const address = addressOf(settings, name);
  say(`Waiting for ${address}...`);
  const { open, needsCode } = await waitForSite(address);
  if (!open) throw new Stop(`Someone already signed up at ${address}, so its setup link no longer works.`);
  if (!needsCode) throw new Stop(`${address} doesn't ask for a setup code. Don't send it: anyone could sign up.`);
  return `${address}/#setup=${variables.SETUP_CODE}`;
}

/**
 * Backs up a household, then updates it to the newest `release`. It keeps its
 * variables, except for those in `changes`. `say` gets each step.
 */
export async function updateHousehold(settings, { name, stack }, changes, say) {
  say(`${name}: backing up...`);
  await backUp(settings, { stack }, "before-update");
  say(`${name}: updating, which can take several minutes...`);
  await redeployStack(settings, stack, { ...variablesOf(stack), ...changes });
  await waitForStack(settings, stack.Id);
  await waitForSite(addressOf(settings, name));
  say(`${name}: done`);
}

async function invite(settings, name, email) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Stop(`${email} isn't an email address.`);
  const setupLink = await setUpHousehold(settings, sharedSettings(settings), name, console.log);
  const link = gmailLink(settings, email, setupLink);
  openInBrowser(link);
  console.log(`
${name} is ready. The invitation opens in Gmail: read it and press Send.

If it didn't open, use this link:

${link}

Or send them the setup link yourself: ${setupLink}`);
}

async function update(settings, names) {
  const households = await findHouseholds(settings);
  const unknown = names.filter((name) => !households.some((each) => each.name === name));
  if (unknown.length) throw new Stop(`Not a household in Portainer: ${unknown.join(", ")}`);
  for (const household of households)
    if (!names.length || names.includes(household.name))
      await updateHousehold(settings, household, sharedSettings(settings), console.log);
}

// The admin page (scripts/householdsAdmin.mjs) only borrows the functions
if (import.meta.main) {
  const [command, ...args] = process.argv.slice(2);
  try {
    if (command === "invite" && args.length === 2) await invite(readSettings(), ...args);
    else if (command === "update") await update(readSettings(), args);
    else throw new Stop("Usage: node scripts/households.mjs invite <name> <email>\n       node scripts/households.mjs update [name ...]");
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    console.error(error.message);
    process.exitCode = 1;
  }
}
