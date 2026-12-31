// The hosted households' admin page (docs/plans/households-admin.md), as its
// own Portainer stack (docker-compose-households-admin.yml): every household's
// state, version, newest backup and usage, and buttons to back one up, update
// them, invite a new one and update the page itself.
//
// What a button does is in scripts/households.mjs, which the command line uses
// too. The households are the stacks made with docker-compose-household.yml, so
// prod and dev are never listed or touched. The backups folder is mounted
// read-only, for the backups' ages.
//
// A button starts a job, one at a time. It runs here, not in the browser, so a
// phone that locks doesn't stop it, and every device sees how it goes.
//
// Whoever signs in here can reach every household, so SWAG only lets the home
// network in (docs/ops/hosting-households.md, "The admin page"), and it has a
// password of its own. A restart signs everyone out.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import {
  addressOf,
  backUp,
  DEPLOYING,
  FAILED,
  findHouseholds,
  portainer,
  readUsage,
  redeployStack,
  setUpHousehold,
  sharedSettings,
  Stop,
  updateHousehold,
  variablesOf,
  waitForStack,
  wasUsed,
} from "./households.mjs";
import { backupProblem, newestBackup } from "./watch.mjs";

const PAGE = path.join(import.meta.dirname, "../households-admin/page.html");
const OWN_FILE = "docker-compose-households-admin.yml";
const CODE = "https://raw.githubusercontent.com/KristianMarshall/open-envelopes";
const REQUIRED = ["PORTAINER_URL", "PORTAINER_TOKEN", "ADMIN_PASSWORD", "DOMAIN", "BACKUP_ROOT", "BACKUPS_DIR"];
const SHORTEST_PASSWORD = 12;
const SESSION_HOURS = 12;
// The __Host- prefix keeps another site on the same domain from setting it
const COOKIE = "__Host-session";
// After this many wrong passwords, nobody can try for the rest of the time
const WRONG_TRIES = 10;
const WRONG_MINUTES = 15;
// How long a finished job stays on the page: an invitation's has its setup link
const SHOW_JOB_MINUTES = 30;
// An update waits until nobody has used the household for this long, but not
// for ever: it only interrupts them for a moment
const QUIET_MINUTES = 5;
const LONGEST_WAIT_MINUTES = 30;
const LOOK_AGAIN_SECONDS = 10;

/** An answer other than 200, with a message for the page */
class Refusal extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** What a household's address says: `up`, `new` (nobody signed up yet), `deleted` or `down`, and why */
async function siteState(address, isRetry = false) {
  try {
    // Answers only when the frontend, the backend and the database all work
    const response = await fetch(`${address}/api/register/open`, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) return { state: "down", reason: `Its address answers ${response.status}` };
    const { open, deleted } = await response.json();
    if (deleted) return { state: "deleted" };
    return { state: open ? "new" : "up" };
  } catch (error) {
    // One lost name lookup or connection doesn't mean it's down
    if (!isRetry && error.name !== "TimeoutError") {
      await sleep(1000);
      return siteState(address, true);
    }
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

/** Whether a stack can be updated. An update that failed can be tried again. */
const isBehind = (stack, version, release) =>
  stack.Status === FAILED || (stack.Status !== DEPLOYING && Boolean(version && release && version !== release));

/** One household, as the page shows it */
async function describe(settings, release, { name, stack }) {
  const address = addressOf(settings, name);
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
    canUpdate: isBehind(stack, version, release),
    newestBackup: hasFolder ? newestBackup(folder) : undefined,
    backupIsLate: !hasFolder || Boolean(backupProblem(folder)),
    problems: [
      !updating && site.reason,
      stack.Status === FAILED && "Its last update failed: see its stack in Portainer",
    ].filter(Boolean),
  };
}

/** The stack this page runs in, whatever it's called in Portainer */
async function findOwnStack(settings) {
  const stacks = await portainer(settings, "GET", "/stacks");
  return stacks.find((each) => each.EntryPoint === OWN_FILE);
}

/** This page's own version, or undefined when Portainer doesn't have it, as while developing */
async function describeOwn(settings, release) {
  const stack = await findOwnStack(settings);
  if (!stack) return undefined;
  const version = await appVersion(stack.GitConfig.ConfigHash);
  return { version, canUpdate: isBehind(stack, version, release) };
}

/** Every household as the page shows it, the page itself, and the version on `release` */
async function lookAtAll(settings) {
  const [found, release] = await Promise.all([findHouseholds(settings), appVersion("release")]);
  const [own, ...households] = await Promise.all([
    describeOwn(settings, release),
    ...found.map((each) => describe(settings, release, each)),
  ]);
  return { households, own, release };
}

/**
 * Updates this page. Portainer builds the new one first and goes on by itself
 * when it then replaces the container this runs in, so this seldom gets to its
 * end: only when the build fails, or when nothing in the page changed.
 */
async function updateOwn(settings, say) {
  const stack = await findOwnStack(settings);
  if (!stack) throw new Stop(`No stack in Portainer is made from ${OWN_FILE}.`);
  say("This takes about a minute. Then the page opens again, and you sign in again.");
  await redeployStack(settings, stack, variablesOf(stack));
  await waitForStack(settings, stack.Id);
  return "This page has the newest version.";
}

/** Whether someone used a household in the last few minutes */
async function isInUse(settings, household) {
  try {
    return await wasUsed(settings, household, Date.now() - QUIET_MINUTES * 60_000);
  } catch (error) {
    // One whose web server isn't there, as after a failed update, has to stay updatable
    console.error(`Can't tell whether ${household.name} is in use: ${error.message}`);
    return false;
  }
}

/**
 * Updates households one at a time, each when nobody is using it: the others go
 * first meanwhile. Stops at the first that fails.
 */
async function updateWhenQuiet(settings, households, say, wait) {
  let left = households;
  const told = new Set();
  const firstQuiet = async () => {
    for (const household of left) {
      if (!(await isInUse(settings, household))) return household;
      if (!told.has(household.name)) say(`${household.name}: in use, so it waits for ${QUIET_MINUTES} quiet minutes`);
      told.add(household.name);
    }
  };
  while (left.length) {
    const next = wait.isOver() ? left[0] : await firstQuiet();
    if (next) {
      wait.stop();
      await updateHousehold(settings, next, {}, say);
      left = left.filter((each) => each !== next);
    } else await wait.aMoment();
  }
}

/** Updates the households that have an update, the test household first, and stops at the first that fails */
async function updateAll(settings, say, wait) {
  const { households, release } = await lookAtAll(settings);
  if (!release) throw new Stop("GitHub doesn't answer, so the newest version isn't known. Nothing was updated.");
  const behind = households.filter((each) => each.canUpdate).map((each) => each.name);
  const found = (await findHouseholds(settings)).filter((each) => behind.includes(each.name));
  const isTest = (household) => household.name === settings.TEST_HOUSEHOLD;
  await updateWhenQuiet(settings, found.filter(isTest), say, wait);
  await updateWhenQuiet(settings, found.filter((each) => !isTest(each)), say, wait);
  return "Every household has the newest version.";
}

/** Sets up a new household; returns the link its first person signs up with */
async function invite(settings, name, say) {
  // They are the same for every household, and Portainer has them
  const [other] = await findHouseholds(settings);
  if (!other) throw new Stop("The first household is invited from your computer, which has the shared settings.");
  return await setUpHousehold(settings, sharedSettings(variablesOf(other.stack)), name, say);
}

/**
 * A job's waiting for quiet: until it has waited long enough in all, or someone
 * says on the page to go on now or to cancel. The job has `waiting` meanwhile.
 */
function makeWait(job) {
  let left = LONGEST_WAIT_MINUTES * 60_000;
  const answer = new AbortController();
  return {
    isOver: () => left <= 0 || answer.signal.aborted,
    async aMoment() {
      job.waiting = true;
      const started = Date.now();
      // An answer ends it early
      await sleep(LOOK_AGAIN_SECONDS * 1000, undefined, { signal: answer.signal }).catch(() => {});
      left -= Date.now() - started;
    },
    /** Before the job goes on, unless it was cancelled */
    stop() {
      job.waiting = false;
      if (answer.signal.reason === "cancel") throw new Stop("Cancelled. What wasn't updated yet stays as it was.");
    },
    answer: (what) => answer.abort(what),
  };
}

/** The one job that runs, or the last one */
function makeJobs() {
  let job;
  let wait;
  return {
    /**
     * Starts one: `work` gets a function that adds a step, and a way to wait;
     * it returns what the job adds at its end
     */
    start(title, household, work) {
      if (job?.state === "running") throw new Refusal(409, `Busy: ${job.title}. Try again when it's done.`);
      const started = { title, household, state: "running", steps: [] };
      job = started;
      wait = makeWait(started);
      const finish = (end) => Object.assign(started, end, { finished: Date.now() });
      const say = (step) => {
        started.steps.push(step);
        console.log(`${title}: ${step}`);
      };
      work(say, wait).then(
        (end) => finish({ state: "done", ...end }),
        (error) => {
          console.error(error instanceof Stop ? `${title}: ${error.message}` : error);
          const message = error instanceof Stop ? error.message : "Something went wrong: see the log.";
          finish({ state: "failed", message });
        },
      );
    },
    /** Ends the job's waiting: "now" goes on with it, "cancel" ends it */
    endWait(what) {
      if (!job?.waiting) throw new Refusal(409, "Nothing is waiting any more.");
      if (what !== "now" && what !== "cancel") throw new Refusal(400, "It's now or cancel.");
      wait.answer(what);
    },
    current: () => (job?.finished < Date.now() - SHOW_JOB_MINUTES * 60_000 ? undefined : job),
  };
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
  const jobs = makeJobs();

  const household = async (req) => {
    const { name } = await readBody(req);
    const found = (await findHouseholds(settings)).find((each) => each.name === name);
    if (!found) throw new Refusal(404, "There is no household with that name.");
    return found;
  };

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
    "GET /api/households": async () => ({ ...(await lookAtAll(settings)), job: jobs.current() }),
    // Apart from the list, which doesn't wait for it
    "GET /api/usage": async () => ({ usage: await readUsage(settings) }),
    // For following a job, without asking Portainer each time
    "GET /api/job": async () => ({ job: jobs.current() }),
    "POST /api/backup": async (req) => {
      const found = await household(req);
      jobs.start(`Backing up ${found.name}`, found.name, async () => ({ message: await backUp(settings, found) }));
      return { job: jobs.current() };
    },
    "POST /api/update": async (req) => {
      const found = await household(req);
      jobs.start(`Updating ${found.name}`, found.name, (say, wait) => updateWhenQuiet(settings, [found], say, wait));
      return { job: jobs.current() };
    },
    "POST /api/update-all": async () => {
      jobs.start("Updating every household", undefined, async (say, wait) => ({ message: await updateAll(settings, say, wait) }));
      return { job: jobs.current() };
    },
    "POST /api/end-wait": async (req) => {
      jobs.endWait((await readBody(req)).what);
      return { job: jobs.current() };
    },
    "POST /api/update-page": async () => {
      jobs.start("Updating this page", undefined, async (say) => ({ message: await updateOwn(settings, say) }));
      return { job: jobs.current() };
    },
    "POST /api/invite": async (req) => {
      const { name } = await readBody(req);
      // The link has the setup code, so it's only on the page, never in the log
      jobs.start(`Setting up ${name}`, undefined, async (say) => ({ setupLink: await invite(settings, name, say) }));
      return { job: jobs.current() };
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
