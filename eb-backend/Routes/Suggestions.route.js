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
      res.send(await suggestions.setDaysAhead(suggestions.daysAheadFromBody(req.body), req.eventSourceID));
    }),
  );

router
  .route("/suggestion/refusal")
  .post(
    asyncHandler(async (req, res) => {
      res.send(await suggestions.addRefusals([suggestions.refusalFromBody(req.body)], req.eventSourceID));
    }),
  )
  .delete(
    asyncHandler(async (req, res) => {
      res.send(await suggestions.deleteRefusals([suggestions.refusalToDelete(req.body)], req.eventSourceID));
    }),
  );

module.exports = router;
