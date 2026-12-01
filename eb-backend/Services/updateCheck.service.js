// Whether a newer version of the app has been published, for the top bar's
// update notice (Routes/Updates.route.js). While the install's update check
// is on (appSettings), it asks GitHub's container registry for the tags of
// the published frontend image when the server starts and then every hour
// (two small requests), so a release shows within the hour and the nightly
// updater installs it that night, and keeps the highest version in memory, so a
// page never waits for it. Nothing about the budget is sent. Only a public
// image answers. UPDATE_SOURCE=mock (the e2e backend) answers 1.0.0 without
// asking anyone. After each check it rewrites the status folder's
// update-settings file, which tells the updater container the newest version.
//
// It also holds an Update now request (POST /api/updates/install; plan:
// docs/features/update-now-and-reload.md) in memory, never in the database: the
// update stops this backend, and the new one starts without it, so a request
// can't be acted on twice. It ends when the updater reports a result newer
// than the request, or after an hour (an update that never started).
const { settings } = require("../db/queries");
const { highestVersion } = require("../utils/version");
const { writeUpdateSettings } = require("./statusFolder.service");

const IMAGE = "kristianmarshall/envelope-budget-frontend";
const HOUR = 60 * 60 * 1000;

let latest = null;
let timer = null;
// Why the last check failed, or null when it worked
let lastError = null;
// { version, since }: the Update now request, since an ISO time
let installRequest = null;

/** The highest version tag of the published image */
async function fetchLatest() {
  if (process.env.UPDATE_SOURCE === "mock") return "1.0.0";
  const signal = AbortSignal.timeout(10_000);
  // The registry's anonymous token, which only reads public images
  const tokenResponse = await fetch(`https://ghcr.io/token?scope=repository:${IMAGE}:pull`, { signal });
  if (!tokenResponse.ok) throw new Error(`the registry's token answered ${tokenResponse.status}`);
  const { token } = await tokenResponse.json();
  const tagsResponse = await fetch(`https://ghcr.io/v2/${IMAGE}/tags/list?n=1000`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
  if (!tagsResponse.ok) throw new Error(`the registry's tag list answered ${tagsResponse.status}`);
  const { tags } = await tagsResponse.json();
  return highestVersion(tags ?? []);
}

/** Checks now (when the setting is on) and plans the next check */
async function checkForUpdate() {
  clearTimeout(timer);
  timer = null;
  if (!(await settings.getAppSettings()).updateCheck) {
    latest = null;
    await saveUpdateSettings();
    return;
  }
  try {
    latest = await fetchLatest();
    lastError = null;
  } catch (error) {
    lastError = error.message;
    console.warn(`Update check failed: ${error.message}`);
  }
  timer = setTimeout(() => checkForUpdate().catch(console.error), HOUR);
  timer.unref();
  await saveUpdateSettings();
}

/** Settings' Check now: checks at once (and starts the hourly wait again); the error when GitHub didn't answer, else null */
async function checkNow() {
  await checkForUpdate();
  return lastError;
}

/** Writes the settings, the newest version and an Update now request to the status folder's update-settings */
async function saveUpdateSettings() {
  const { updateCheck, autoUpdate, timeZone } = await settings.getAppSettings();
  await writeUpdateSettings({
    autoUpdate,
    timeZone,
    latest: updateCheck ? latest : null,
    installNow: installRequest?.version ?? null,
  });
}

/** Asks the updater to install `version` now */
async function requestInstall(version) {
  installRequest = { version, since: new Date().toISOString() };
  await saveUpdateSettings();
}

/**
 * The Update now request still under way, or null; `lastUpdate` is
 * update.json (the updater's last result). A finished or abandoned one is
 * cleared from update-settings.
 */
async function installing(lastUpdate, now = Date.now()) {
  if (!installRequest) return null;
  const since = Date.parse(installRequest.since);
  const finished = lastUpdate && Date.parse(lastUpdate.time) > since;
  if (finished || now - since > HOUR) {
    installRequest = null;
    await saveUpdateSettings();
  }
  return installRequest;
}

/** The newest published version, or null when unknown or the check is off */
function latestVersion() {
  return latest;
}

module.exports = { checkForUpdate, checkNow, latestVersion, saveUpdateSettings, requestInstall, installing };
