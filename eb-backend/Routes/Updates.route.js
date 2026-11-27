// The top bar's update notice (Components/Topbar/UpdateNotice.jsx) and its
// switch in Settings > Display. GET answers the newest published version
// (null when unknown or the check is off); PATCH { enabled } turns the daily
// check on or off for the whole install (Services/updateCheck.service.js).
const express = require("express");
const router = express.Router();
const { settings } = require("../db/queries");
const { asyncHandler } = require("../Middleware");
const { pickColumns, flag } = require("../utils/pickColumns");
const { toBoolean } = require("../utils/common");
const { checkForUpdate, latestVersion } = require("../Services/updateCheck.service");

router
  .route("/updates")
  .get(
    asyncHandler(async (req, res) => {
      const { updateCheck } = await settings.getAppSettings();
      res.json({ enabled: updateCheck, latest: updateCheck ? latestVersion() : null });
    }),
  )
  .patch(
    asyncHandler(async (req, res) => {
      const enabled = toBoolean(pickColumns(req.body, { enabled: flag }, { required: ["enabled"] }).enabled);
      await settings.setUpdateCheck(enabled);
      // Checks now when turned on (the next page load shows the answer),
      // clears the answer when turned off
      checkForUpdate().catch(console.error);
      res.json({ enabled });
    }),
  );

module.exports = router;
