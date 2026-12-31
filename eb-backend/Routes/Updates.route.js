// The sidebar's update notice (Components/Sidebar/UpdateNotice.jsx) and the
// "Updates and backups" section of Settings > Display. GET answers
// { enabled, latest, timeZone, autoUpdate, backup }: the daily check's switch
// and the newest published version (null when unknown or the check is off;
// Services/updateCheck.service.js), the household's time zone, and what the
// updater and backup containers reported in the status folder
// (Services/statusFolder.service.js; each null when not running),
// `installing` ({ version, since } while an Update now runs, else null) and
// `hosted` (HOSTED is set: the hosted households, whose updates are installed
// for them).
// PATCH { enabled?, autoUpdate?, timeZone? } saves the install's settings for
// everyone and rewrites the status folder's update-settings. POST /install
// (Update now; docs/features/update-now-and-reload.md) asks the updater
// container to install the newest version at once. POST /check (Settings'
// Check now) asks GitHub at once and answers like GET.
const express = require("express");
const router = express.Router();
const { settings } = require("../db/queries");
const { asyncHandler } = require("../Middleware");
const ApiError = require("../utils/ApiError");
const { pickColumns, flag } = require("../utils/pickColumns");
const { toBoolean } = require("../utils/common");
const { isTimeZone, statusSections, installProblem } = require("../utils/statusFiles");
const {
  checkForUpdate,
  checkNow,
  latestVersion,
  saveUpdateSettings,
  requestInstall,
  installing,
} = require("../Services/updateCheck.service");
const { readStatus } = require("../Services/statusFolder.service");

const timeZone = (value, name) => {
  if (!isTimeZone(value)) throw new ApiError(400, `${name} must be a time zone such as America/Toronto.`);
  return value;
};

async function updatesAnswer(status) {
  status ??= await readStatus();
  const { updateCheck, autoUpdate, timeZone } = await settings.getAppSettings();
  const sections = statusSections(status, { autoUpdate, now: Date.now() });
  return {
    enabled: updateCheck,
    latest: updateCheck ? latestVersion() : null,
    timeZone,
    ...sections,
    installing: await installing(status.update),
    hosted: Boolean(process.env.HOSTED),
  };
}

router
  .route("/updates")
  .get(
    asyncHandler(async (req, res) => {
      res.json(await updatesAnswer());
    }),
  )
  .patch(
    asyncHandler(async (req, res) => {
      const body = pickColumns(req.body, { enabled: flag, autoUpdate: flag, timeZone });
      if (Object.keys(body).length === 0) throw new ApiError(400, "Send enabled, autoUpdate or timeZone.");
      const before = await settings.getAppSettings();
      const changes = {
        updateCheck: toBoolean(body.enabled),
        autoUpdate: toBoolean(body.autoUpdate),
        timeZone: body.timeZone,
      };
      await settings.updateAppSettings(changes);
      await saveUpdateSettings();
      // Checks now when turned on (the next page load shows the answer),
      // clears the answer when turned off
      if (changes.updateCheck !== undefined && changes.updateCheck !== before.updateCheck)
        checkForUpdate().catch(console.error);
      res.json(await updatesAnswer());
    }),
  );

router.post(
  "/updates/check",
  asyncHandler(async (req, res) => {
    if (!(await settings.getAppSettings()).updateCheck) throw new ApiError(400, "Turn on Check for updates first.");
    const error = await checkNow();
    if (error) throw new ApiError(502, `GitHub didn't answer (${error}). Try again later.`);
    res.json(await updatesAnswer());
  }),
);

router.post(
  "/updates/install",
  asyncHandler(async (req, res) => {
    const status = await readStatus();
    const answer = await updatesAnswer(status);
    const problem = installProblem({ ...answer, failedVersions: status.failedVersions });
    if (problem) throw new ApiError(400, problem);
    await requestInstall(answer.latest);
    res.json(await updatesAnswer(status));
  }),
);

module.exports = router;
