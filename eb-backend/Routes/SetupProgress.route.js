// GET /api/setup-progress: which steps of the getting-started checklist are
// done (the main layout loader reads it after every save and SSE burst);
// PATCH skips or unskips a next step; POST .../installed notes the app ran installed;
// POST .../invite-toured notes that someone finished the invite tour.
const express = require("express");
const router = express.Router();
const { setupProgress } = require("../db/queries");
const { asyncHandler } = require("../Middleware");

router.get(
  "/setup-progress",
  asyncHandler(async (req, res) => {
    res.send(await setupProgress.getSetupProgress());
  })
);

router.patch(
  "/setup-progress",
  asyncHandler(async (req, res) => {
    const change = setupProgress.setupSkippedFromBody(req.body);
    res.send({
      skipped: await setupProgress.updateSkipped(change, req.eventSourceID),
    });
  })
);

router.post(
  "/setup-progress/installed",
  asyncHandler(async (req, res) => {
    await setupProgress.markInstalled();
    res.send({ appInstalled: true });
  })
);

router.post(
  "/setup-progress/invite-toured",
  asyncHandler(async (req, res) => {
    await setupProgress.markInviteToured(req.eventSourceID);
    res.send({ inviteToured: true });
  })
);

module.exports = router;
