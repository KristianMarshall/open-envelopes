const express = require("express");
const router = express.Router();
const { settings } = require("../db/queries/index.js");

router.get("/settings/timeOptions", async (req, res, next) => {
  try {
    const result = await settings.getTimeOptions();
    res.send(result);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
