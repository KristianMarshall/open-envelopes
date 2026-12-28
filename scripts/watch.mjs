// Watches the hosted households (docs/ops/hosting-households.md, "The down
// alert"), as the `watch` service of docker-compose-households-db.yml.
//
// Every 5 minutes it opens each household's address and looks at the age of
// its newest backup, then tells an outside service, Healthchecks.io, whether
// all is well (PING_URL) or not (PING_URL/fail). That service sends the email,
// also when it hears nothing: so a power cut, a lost connection or a server
// that is down is noticed too, which nothing on the server could report.
//
// The households are the folders in /backups, one each. Their names stay in
// this container's log; the outside service only gets how many have a problem.
import { readdirSync, statSync } from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const EVERY = 5 * 60_000;
// Backups are made once a day; the rest is for a slow one
const OLDEST_BACKUP_HOURS = 26;
// A household that is being updated is away for a moment
const TRIES = 3;

/** The households, by the names of their backups folders */
export const households = (folder) =>
  readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && /^[a-z][a-z0-9-]*$/.test(entry.name))
    .map((entry) => entry.name);

/** What's wrong with a household's address, or undefined */
export async function siteProblem(address, wait = 20_000) {
  let problem;
  for (let tries = 1; tries <= TRIES; tries++) {
    if (tries > 1) await sleep(wait);
    try {
      // Answers only when the frontend, the backend and the database all work
      const response = await fetch(`${address}/api/health`, { signal: AbortSignal.timeout(10_000) });
      if (response.ok) return undefined;
      problem = `${address} answers ${response.status}`;
    } catch (error) {
      problem = `${address} doesn't answer (${error.cause?.message ?? error.message})`;
    }
  }
  return problem;
}

/** When the newest backup in a household's folder was made (ms), or undefined */
export function newestBackup(folder) {
  const times = readdirSync(folder)
    .filter((file) => /^budget-.*\.sql\.gz$/.test(file))
    .map((file) => statSync(path.join(folder, file)).mtimeMs);
  return times.length ? Math.max(...times) : undefined;
}

/** What's wrong with the newest backup in a household's folder, or undefined */
export function backupProblem(folder) {
  const newest = newestBackup(folder);
  if (!newest) return "it has no backup";
  const hours = Math.floor((Date.now() - newest) / 3_600_000);
  return hours >= OLDEST_BACKUP_HOURS ? `its newest backup is ${hours} hours old` : undefined;
}

/** Checks every household; each problem is a line that starts with its name */
export async function check(folder, domain, wait) {
  const names = households(folder);
  const problems = await Promise.all(
    names.map(async (name) => {
      const found = [
        await siteProblem(`https://${name}.${domain}`, wait),
        backupProblem(path.join(folder, name)),
      ].filter(Boolean);
      return found.length ? `${name}: ${found.join(", and ")}` : undefined;
    }),
  );
  return { count: names.length, problems: problems.filter(Boolean) };
}

/** Tells the outside service how it went */
async function report(pingUrl, { count, problems }) {
  // No household at all is a problem too: BACKUP_ROOT may be the wrong folder
  const ok = count > 0 && !problems.length;
  const text = count ? `Households with a problem: ${problems.length} of ${count}` : "No household found";
  for (const problem of problems) console.error(problem);
  if (!ok) console.error(`${text}.`);
  if (!pingUrl) return;
  try {
    const response = await fetch(ok ? pingUrl : `${pingUrl}/fail`, {
      method: "POST",
      body: `${text}. The watch container's log says more.`,
      signal: AbortSignal.timeout(10_000),
    });
    // A mistyped address also answers 200, with "OK (not found)"
    const answer = (await response.text()).trim();
    if (answer !== "OK") console.error(`The alert service answered ${response.status}: ${answer}`);
  } catch (error) {
    console.error(`Can't reach the alert service: ${error.cause?.message ?? error.message}`);
  }
}

if (import.meta.main) {
  const { BACKUPS_DIR = "/backups", DOMAIN, PING_URL } = process.env;
  console.log(`Watching the households at ${DOMAIN} every 5 minutes.`);
  if (!PING_URL) console.log("WATCH_PING_URL is empty: problems are only written here, and nobody gets an email.");
  while (true) {
    await report(PING_URL, await check(BACKUPS_DIR, DOMAIN));
    await sleep(EVERY);
  }
}
