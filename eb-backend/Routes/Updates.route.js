// The top bar's update notice (Components/Topbar/UpdateNotice.jsx) and the
// "Updates and backups" section of Settings > Display. GET answers
// { enabled, latest, timeZone, autoUpdate, backup }: the daily check's switch
// and the newest published version (null when unknown or the check is off;
// Services/updateCheck.service.js), the household's time zone, and what the
// updater and backup containers reported in the status folder
// (Services/statusFolder.service.js; each null when not running). PATCH
// { enabled?, autoUpdate?, timeZone? } saves the install's settings for
// everyone and rewrites the status folder's update-settings.
const express = require("express");
const router = express.Router();
const { settings } = require("../db/queries");
const { asyncHandler } = require("../Middleware");
const ApiError = require("../utils/ApiError");
const { pickColumns, flag } = require("../utils/pickColumns");
const { toBoolean } = require("../utils/common");
const { isTimeZone, statusSections } = require("../utils/statusFiles");
const { checkForUpdate, latestVersion, saveUpdateSettings } = require("../Services/updateCheck.service");
const { readStatus } = require("../Services/statusFolder.service");

const timeZone = (value, name) => {
  if (!isTimeZone(value)) throw new ApiError(400, `${name} must be a time zone such as America/Toronto.`);
  return value;
};

async function updatesAnswer() {
  const { updateCheck, autoUpdate, timeZone } = await settings.getAppSettings();
  const sections = statusSections(await readStatus(), { autoUpdate, now: Date.now() });
  return { enabled: updateCheck, latest: updateCheck ? latestVersion() : null, timeZone, ...sections };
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

module.exports = router;
