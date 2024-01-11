const express = require("express");
const router = express.Router();
const { settings } = require("../db/queries");
const { asyncHandler } = require("../Middleware");

router.get(
  "/settings/timeOptions",
  asyncHandler(async (req, res) => {
    const result = await settings.getTimeOptions();
    res.send(result);
  })
);

module.exports = router;
