// Whether a newer version of the app has been published, for the top bar's
// update notice (Routes/Updates.route.js). While the install's update check
// is on (appSettings), it asks GitHub's container registry for the tags of
// the published frontend image when the server starts and then once a day
// (an hour after a failure), and keeps the highest version in memory, so a
// page never waits for it. Nothing about the budget is sent. Only a public
// image answers. UPDATE_SOURCE=mock (the e2e backend) answers 1.0.0 without
// asking anyone. After each check it rewrites the status folder's
// update-settings file, which tells the updater container the newest version.
const { settings } = require("../db/queries");
const { highestVersion } = require("../utils/version");
const { writeUpdateSettings } = require("./statusFolder.service");

const IMAGE = "kristianmarshall/envelope-budget-frontend";
const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

let latest = null;
let timer = null;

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
  let next = DAY;
  try {
    latest = await fetchLatest();
  } catch (error) {
    console.warn(`Update check failed: ${error.message}`);
    next = HOUR;
  }
  timer = setTimeout(() => checkForUpdate().catch(console.error), next);
  timer.unref();
  await saveUpdateSettings();
}

/** Writes the settings and the newest version to the status folder's update-settings */
async function saveUpdateSettings() {
  const { updateCheck, autoUpdate, timeZone } = await settings.getAppSettings();
  await writeUpdateSettings({ autoUpdate, timeZone, latest: updateCheck ? latest : null });
}

/** The newest published version, or null when unknown or the check is off */
function latestVersion() {
  return latest;
}

module.exports = { checkForUpdate, latestVersion, saveUpdateSettings };
