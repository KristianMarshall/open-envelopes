// GET /api/setup-progress: which steps of the getting-started checklist are
// done (the main layout loader reads it after every save and SSE burst).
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

module.exports = router;
