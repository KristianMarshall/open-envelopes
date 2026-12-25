const express = require("express");
const router = express.Router();
const { suggestions } = require("../db/queries");
const { asyncHandler } = require("../Middleware");

// Suggested transactions: { daysAhead, refusals } for the whole household
router
  .route("/suggestion")
  .get(
    asyncHandler(async (req, res) => {
      res.send(await suggestions.getSuggestionSettings());
    }),
  )
  .patch(
    asyncHandler(async (req, res) => {
      res.send(await suggestions.setDaysAhead(suggestions.daysAheadFromBody(req.body)));
    }),
  );

router
  .route("/suggestion/refusal")
  .post(
    asyncHandler(async (req, res) => {
      res.send(await suggestions.addRefusal(suggestions.refusalFromBody(req.body)));
    }),
  )
  .delete(
    asyncHandler(async (req, res) => {
      res.send(await suggestions.deleteRefusal(suggestions.refusalToDelete(req.body)));
    }),
  );

module.exports = router;
