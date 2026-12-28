// The hosted households' admin page (docs/plans/households-admin.md), as its
// own Portainer stack (docker-compose-households-admin.yml): every household's
// state, version and newest backup, and a button that backs one up.
//
// The households are the stacks in Portainer made with
// docker-compose-household.yml, so prod and dev are never listed or touched.
// Portainer passes on Docker's own API, so a command runs in a household's
// container without this one controlling Docker. The backups folder is mounted
// read-only, for the backups' ages.
//
// Whoever signs in here can reach every household, so SWAG only lets the home
// network in (docs/ops/hosting-households.md, "The admin page"), and it has a
// password of its own. A restart signs everyone out.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";

import { DEPLOYING, FAILED, HOUSEHOLD_FILE, portainer, portainerText, stackName, Stop } from "./households.mjs";
import { backupProblem, newestBackup } from "./watch.mjs";

const PAGE = path.join(import.meta.dirname, "../households-admin/page.html");
const CODE = "https://raw.githubusercontent.com/KristianMarshall/open-envelopes";
const REQUIRED = ["PORTAINER_URL", "PORTAINER_TOKEN", "ADMIN_PASSWORD", "DOMAIN", "BACKUPS_DIR"];
const SHORTEST_PASSWORD = 16;
const SESSION_HOURS = 12;
// The __Host- prefix keeps another site on the same domain from setting it
const COOKIE = "__Host-session";
// After this many wrong passwords, nobody can try for the rest of the time
const WRONG_TRIES = 10;
const WRONG_MINUTES = 15;

/** An answer other than 200, with a message for the page */
class Refusal extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** The hosted households in Portainer: their names and stacks, by name */
async function findHouseholds(settings) {
  const stacks = await portainer(settings, "GET", "/stacks");
  return stacks
    .filter((stack) => stack.AdditionalFiles?.includes(HOUSEHOLD_FILE) && stack.Name.startsWith(stackName("")))
    .map((stack) => ({ name: stack.Name.slice(stackName("").length), stack }))
    .toSorted((a, b) => a.name.localeCompare(b.name));
}

/** What a household's address says: `up`, `new` (nobody signed up yet), `deleted` or `down`, and why */
async function siteState(address) {
  try {
    // Answers only when the frontend, the backend and the database all work
    const response = await fetch(`${address}/api/register/open`, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) return { state: "down", reason: `Its address answers ${response.status}` };
    const { open, deleted } = await response.json();
    if (deleted) return { state: "deleted" };
    return { state: open ? "new" : "up" };
  } catch (error) {
    return { state: "down", reason: `Its address doesn't answer (${error.cause?.message ?? error.message})` };
  }
}

/** The app's version at a commit or branch on GitHub, or undefined when GitHub can't be asked */
async function appVersion(ref) {
  try {
    const response = await fetch(`${CODE}/${ref}/eb-frontend/package.json`, { signal: AbortSignal.timeout(10_000) });
    return response.ok ? (await response.json()).version : undefined;
  } catch {
    return undefined;
  }
}

/** One household, as the page shows it */
async function describe(settings, { name, stack }) {
  const address = `https://${name}.${settings.DOMAIN}`;
  const [site, version] = await Promise.all([siteState(address), appVersion(stack.GitConfig.ConfigHash)]);
  const updating = stack.Status === DEPLOYING;

  // Made with the household's stack
  const folder = path.join(settings.BACKUPS_DIR, name);
  const hasFolder = existsSync(folder);

  return {
    name,
    address,
    state: updating ? "updating" : site.state,
    version,
    newestBackup: hasFolder ? newestBackup(folder) : undefined,
    backupIsLate: !hasFolder || Boolean(backupProblem(folder)),
    problems: [
      !updating && site.reason,
      stack.Status === FAILED && "Its last update failed: see its stack in Portainer",
    ].filter(Boolean),
  };
}

/** Runs a command in a container; returns what it printed and its exit code */
async function runInContainer(settings, endpoint, container, command) {
  const docker = `/endpoints/${endpoint}/docker`;
  // A terminal (Tty) gives plain text; without one Docker mixes in binary headers
  const { Id } = await portainer(settings, "POST", `${docker}/containers/${container}/exec`, {
    Cmd: command,
    Tty: true,
    AttachStdout: true,
    AttachStderr: true,
  });
  // Answers once the command has ended
  const output = await portainerText(settings, "POST", `${docker}/exec/${Id}/start`, { Detach: false, Tty: true });
  const { ExitCode } = await portainer(settings, "GET", `${docker}/exec/${Id}/json`);
  return { output: output.trim(), exitCode: ExitCode };
}

/** Backs up a household now; returns what backup.sh said */
async function backUp(settings, name) {
  const household = (await findHouseholds(settings)).find((each) => each.name === name);
  if (!household) throw new Refusal(404, "There is no household with that name.");
  const { output, exitCode } = await runInContainer(
    settings,
    household.stack.EndpointId,
    `${stackName(name)}-backup-1`,
    ["backup.sh", "now"],
  );
  if (exitCode !== 0) throw new Refusal(502, output || `The backup failed (exit code ${exitCode}).`);
  return output;
}

/** Who is signed in, and the checks on a password. Kept in memory only. */
function makeSessions(password) {
  const digest = (text) => createHash("sha256").update(text).digest();
  const expected = digest(password);
  const sessions = new Map(); // token: when it ends
  let wrong = []; // when each wrong password was tried

  return {
    /** Returns a new session's token, or refuses */
    signIn(given) {
      wrong = wrong.filter((time) => time > Date.now() - WRONG_MINUTES * 60_000);
      if (wrong.length >= WRONG_TRIES)
        throw new Refusal(429, `Too many wrong passwords. Try again in ${WRONG_MINUTES} minutes.`);
      // Digests have one length, which timingSafeEqual needs
      if (typeof given !== "string" || !timingSafeEqual(digest(given), expected)) {
        wrong.push(Date.now());
        throw new Refusal(401, "That's not the password.");
      }
      const token = randomBytes(32).toString("hex");
      sessions.set(token, Date.now() + SESSION_HOURS * 3_600_000);
      return token;
    },
    isSignedIn: (token) => sessions.get(token) > Date.now(),
    signOut: (token) => sessions.delete(token),
  };
}

const cookie = (token, seconds) =>
  `${COOKIE}=${token}; Path=/; Max-Age=${seconds}; Secure; HttpOnly; SameSite=Strict`;

const readCookie = (req) =>
  req.headers.cookie
    ?.split("; ")
    .find((each) => each.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);

/** Only the page itself may change something, never another site open in the same browser */
function checkOrigin(req) {
  if (req.headers.origin !== `https://${req.headers.host}` && req.headers.origin !== `http://${req.headers.host}`)
    throw new Refusal(403, "That didn't come from this page.");
}

async function readBody(req) {
  let text = "";
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 1000) throw new Refusal(413, "That's too much.");
  }
  try {
    return JSON.parse(text) ?? {};
  } catch {
    throw new Refusal(400, "That isn't JSON.");
  }
}

export function checkSettings(settings) {
  const missing = REQUIRED.filter((key) => !settings[key]);
  if (missing.length) throw new Stop(`Not set: ${missing.join(", ")}`);
  if (settings.ADMIN_PASSWORD.length < SHORTEST_PASSWORD)
    throw new Stop(`ADMIN_PASSWORD needs at least ${SHORTEST_PASSWORD} characters.`);
}

/** The page's server; the settings are REQUIRED's */
export function makeServer(settings) {
  const page = readFileSync(PAGE, "utf8");
  const sessions = makeSessions(settings.ADMIN_PASSWORD);
  let backingUp; // the name of the household being backed up

  const routes = {
    "POST /api/sign-in": async (req, res) => {
      const token = sessions.signIn((await readBody(req)).password);
      res.setHeader("Set-Cookie", cookie(token, SESSION_HOURS * 3600));
      return {};
    },
    "POST /api/sign-out": async (req, res) => {
      sessions.signOut(readCookie(req));
      res.setHeader("Set-Cookie", cookie("", 0));
      return {};
    },
    "GET /api/households": async () => {
      const [households, release] = await Promise.all([
        findHouseholds(settings).then((found) => Promise.all(found.map((each) => describe(settings, each)))),
        appVersion("release"),
      ]);
      return { households, release, backingUp };
    },
    "POST /api/backup": async (req) => {
      const { name } = await readBody(req);
      if (backingUp) throw new Refusal(409, `${backingUp} is being backed up. Try again when it's done.`);
      backingUp = name;
      try {
        const message = await backUp(settings, name);
        console.log(`${name}: ${message}`);
        return { message };
      } finally {
        backingUp = undefined;
      }
    },
  };

  const sendPage = (res) => {
    // Only the page's own script and styles run, whatever text ends up in it
    const nonce = randomBytes(16).toString("base64");
    res.setHeader(
      "Content-Security-Policy",
      `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; img-src data:; ` +
        "connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
    );
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(page.replaceAll("NONCE", nonce));
  };

  return createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    const sendJson = (status, body) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
    };

    const route = `${req.method} ${req.url}`;
    // The page itself holds nothing: it asks for the households once signed in
    if (route === "GET /") return sendPage(res);
    try {
      if (!Object.hasOwn(routes, route)) throw new Refusal(404, "There's nothing here.");
      if (req.method !== "GET") checkOrigin(req);
      if (route !== "POST /api/sign-in" && !sessions.isSignedIn(readCookie(req)))
        throw new Refusal(401, "Sign in first.");
      sendJson(200, await routes[route](req, res));
    } catch (error) {
      const known = error instanceof Refusal || error instanceof Stop;
      if (error.status !== 401) console.error(known ? `${route}: ${error.message}` : error);
      // A Stop is Portainer's: it can't be reached, or it refused
      sendJson(error.status ?? (known ? 502 : 500), { error: known ? error.message : "Something went wrong: see the log." });
    }
  });
}

if (import.meta.main) {
  try {
    checkSettings(process.env);
    makeServer(process.env).listen(8080, () => console.log("The households' admin page is on port 8080."));
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    console.error(error.message);
    process.exitCode = 1;
  }
}
