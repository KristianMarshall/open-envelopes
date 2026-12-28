// The hosted households on the home server (docs/ops/hosting-households.md):
//
//   node scripts/households.mjs invite smith aunt@example.com
//     Makes the household's database, user, secrets and Portainer stack, waits
//     until https://smith.<DOMAIN> asks for its setup code, and opens the
//     invitation in Gmail, ready to send. If it stops halfway, run it again: it
//     goes on with what's missing.
//
//   node scripts/households.mjs update [name ...]
//     Updates the named households, or all of them, to the newest `release` and
//     to the shared settings in server.env, one at a time.
//
// Run it on a computer with Node and Docker that reaches the MariaDB and
// Portainer. The settings come from households/server.env, and a household's
// own secrets are kept in households/<name>.env. It never deletes anything.
//
// The admin page (scripts/householdsAdmin.mjs) uses its functions too.
import { execFileSync, spawn } from "node:child_process";
import { randomBytes, randomInt } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseEnv } from "node:util";

const HOUSEHOLDS = path.join(import.meta.dirname, "../households");
const BRANCH = "refs/heads/release";
// A first build takes several minutes
const TIMEOUT_MINUTES = 30;
// Portainer's numbers for a stack
export const DEPLOYING = 3;
export const FAILED = 4;
// Only a household's stack has it, so it tells them from prod's and dev's
export const HOUSEHOLD_FILE = "docker-compose-household.yml";

const REQUIRED = [
  "MYSQL_HOST",
  "MYSQL_PORT",
  "MYSQL_ADMIN_USER",
  "MYSQL_ADMIN_PASSWORD",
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

const readEnv = (file) => parseEnv(readFileSync(file, "utf8"));
const envFile = (name) => path.join(HOUSEHOLDS, `${name}.env`);

function readSettings() {
  const file = path.join(HOUSEHOLDS, "server.env");
  if (!existsSync(file))
    throw new Stop("Copy households/server.env.example to households/server.env and fill it in first.");
  const settings = readEnv(file);
  const missing = REQUIRED.filter((key) => !settings[key]);
  if (missing.length) throw new Stop(`Empty in households/server.env: ${missing.join(", ")}`);
  return settings;
}

/** Runs SQL as the MariaDB's admin, with the client in the database's image */
function sql(settings, statements) {
  try {
    return execFileSync(
      "docker",
      // The password goes in the environment, not on the command line. The
      // server's own self-signed certificate fails the client's check, as in backup.sh
      ["run", "--rm", "-i", "-e", "MYSQL_PWD", "mariadb:12.0.2", "mariadb", "-N",
        "-h", settings.MYSQL_HOST, "-P", settings.MYSQL_PORT, "-u", settings.MYSQL_ADMIN_USER,
        "--skip-ssl-verify-server-cert"],
      {
        input: statements,
        encoding: "utf8",
        env: { ...process.env, MYSQL_PWD: settings.MYSQL_ADMIN_PASSWORD },
        stdio: ["pipe", "pipe", "inherit"],
      },
    ).trim();
  } catch {
    throw new Stop("The database command failed (the reason is above).");
  }
}

/** Like setup_code in env.sh, e.g. K7QM-3XPD-9TWA: no look-alikes, about 60 bits */
function setupCode() {
  const letters = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const group = () => Array.from({ length: 4 }, () => letters[randomInt(letters.length)]).join("");
  return [group(), group(), group()].join("-");
}

/** The household's own variables, from households/<name>.env or made now */
function householdEnv(settings, name) {
  const file = envFile(name);
  if (existsSync(file)) return readEnv(file);

  // The database and its user have the same name
  const database = `budget_${name.replaceAll("-", "_")}`;
  const found = sql(
    settings,
    `SELECT schema_name FROM information_schema.schemata WHERE schema_name = '${database}'
     UNION SELECT user FROM mysql.user WHERE user = '${database}';`,
  );
  if (found)
    throw new Stop(`${database} is already on the MariaDB, but households/${name}.env isn't here. Nothing was changed.`);

  const address = `https://${name}.${settings.DOMAIN}`;
  const env = {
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
  // Written before the database is made, so its password can't be lost
  const lines = Object.entries(env).map(([key, value]) => `${key}=${value}\n`);
  writeFileSync(file, lines.join(""), { mode: 0o600, flag: "wx" });
  return env;
}

/** Makes the household's database and user; one that exists stays as it is */
function makeDatabase(settings, env) {
  const { MYSQL_DATABASE: database, MYSQL_PASSWORD: password } = env;
  // Every right on its own database only: a restore drops and recreates it. An
  // underscore in GRANT matches any character unless escaped.
  sql(
    settings,
    `CREATE USER IF NOT EXISTS '${database}'@'%' IDENTIFIED BY '${password}';
     GRANT ALL PRIVILEGES ON \`${database.replaceAll("_", "\\_")}\`.* TO '${database}'@'%';
     CREATE DATABASE IF NOT EXISTS \`${database}\`;`,
  );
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

export const stackName = (name) => `budget-${name}`;

/** The variables for a household's stack, in Portainer's form */
const stackEnv = (settings, env) => [
  ...Object.entries(env).map(([name, value]) => ({ name, value })),
  ...SHARED.map((name) => ({ name, value: settings[name] ?? "" })),
];

/** Waits until Portainer has built and started the stack */
async function waitForStack(settings, id) {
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

/** Makes the household's stack, on the same server and from the same repository as households-db */
async function createStack(settings, stacks, name, env) {
  const database = stacks.find((stack) => stack.Name === "households-db");
  if (!database) throw new Stop("There is no stack called households-db in Portainer. Make it first.");
  // Portainer keeps one source per repository and refuses a second one
  const sources = await portainer(settings, "GET", "/gitops/sources");
  const source = sources.find((each) => each.url === database.GitConfig?.URL);
  if (!source) throw new Stop("The households-db stack in Portainer isn't made from the Git repository.");
  const { Id } = await portainer(
    settings,
    "POST",
    `/stacks/create/standalone/repository?endpointId=${database.EndpointId}`,
    {
      name: stackName(name),
      sourceID: source.id,
      repositoryReferenceName: BRANCH,
      composeFile: "docker-compose-server.yml",
      additionalFiles: [HOUSEHOLD_FILE],
      env: stackEnv(settings, env),
    },
  );
  return Id;
}

/** Has Portainer fetch the newest `release`, build it and restart the stack */
async function redeployStack(settings, stack, env) {
  await portainer(settings, "PUT", `/stacks/${stack.Id}/git/redeploy?endpointId=${stack.EndpointId}`, {
    repositoryReferenceName: BRANCH,
    env: stackEnv(settings, env),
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

async function invite(settings, name, email) {
  // Part of the web address, the stack's name and the database's name.
  // `www` is the website's.
  if (!/^[a-z]([a-z0-9-]{0,28}[a-z0-9])?$/.test(name) || name === "www" || name === "server")
    throw new Stop("The name is up to 30 small letters, digits and dashes, starting with a letter (not www or server).");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Stop(`${email} isn't an email address.`);

  // First, so a wrong address or token stops it before anything is made
  const stacks = await portainer(settings, "GET", "/stacks");

  console.log("Making the database...");
  const env = householdEnv(settings, name);
  makeDatabase(settings, env);

  const stack = stacks.find((each) => each.Name === stackName(name));
  if (stack?.Status === FAILED) await redeployStack(settings, stack, env);
  const id = stack?.Id ?? (await createStack(settings, stacks, name, env));
  console.log("Waiting for Portainer to build and start it, which can take several minutes...");
  await waitForStack(settings, id);

  const address = env.PUBLIC_URL;
  console.log(`Waiting for ${address}...`);
  const { open, needsCode } = await waitForSite(address);
  if (!open) throw new Stop(`Someone already signed up at ${address}, so its setup link no longer works.`);
  if (!needsCode) throw new Stop(`${address} doesn't ask for a setup code. Don't send it: anyone could sign up.`);

  const setupLink = `${address}/#setup=${env.SETUP_CODE}`;
  const link = gmailLink(settings, email, setupLink);
  openInBrowser(link);
  console.log(`
${name} is ready. The invitation opens in Gmail: read it and press Send.

If it didn't open, use this link:

${link}

Or send them the setup link yourself: ${setupLink}`);
}

async function update(settings, names) {
  const added = readdirSync(HOUSEHOLDS)
    .filter((file) => file.endsWith(".env") && file !== "server.env")
    .map((file) => file.slice(0, -".env".length));
  const unknown = names.filter((name) => !added.includes(name));
  if (unknown.length) throw new Stop(`Not in households/: ${unknown.join(", ")}`);

  const stacks = await portainer(settings, "GET", "/stacks");
  for (const name of names.length ? names : added) {
    const stack = stacks.find((each) => each.Name === stackName(name));
    if (!stack) {
      console.log(`${name}: no stack in Portainer, skipped`);
      continue;
    }
    console.log(`${name}: updating...`);
    const env = readEnv(envFile(name));
    await redeployStack(settings, stack, env);
    await waitForStack(settings, stack.Id);
    await waitForSite(env.PUBLIC_URL);
    console.log(`${name}: done`);
  }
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
