const express = require("express");
const router = express.Router();
const { netWorthTable, netWorthCategoryTable } = require("../db/queries");
const ApiError = require("../utils/ApiError");
const { asyncHandler } = require("../Middleware");

router
  .route("/networth")
  .get(
    asyncHandler(async (req, res) => {
      const result = await netWorthTable.getNetWorth();
      res.send(result);
    })
  )
  .post(
    asyncHandler(async (req, res) => {
      const result = await netWorthTable.createNetWorthTransaction(
        req.body,
        req.sessionID
      );
      res.send(result);
    })
  )
  .patch(
    asyncHandler(async (req, res) => {
      const result = await netWorthTable.updateNetWorthTransaction(
        req.body,
        req.sessionID
      );
      res.send(result);
    })
  )
  .delete(
    asyncHandler(async (req, res) => {
      if (req.body?.id === undefined || isNaN(req.body?.id))
        throw new ApiError(400, "Invalid net worth transaction ID provided.");

      const result = await netWorthTable.deleteNetWorthTransaction(
        req.body?.id,
        req.sessionID
      );

      if (result.affectedRows === 0)
        throw new ApiError(400, "Net worth transaction not found.");

      res.send(result);
    })
  );

router
  .route("/networth/category")
  .get(
    asyncHandler(async (req, res) => {
      const result = await netWorthCategoryTable.getNetWorthCategory();
      res.send(result);
    })
  )
  .post(
    asyncHandler(async (req, res) => {
      const result = await netWorthCategoryTable.createNetWorthCategory(
        req.body,
        req.sessionID
      );
      res.send(result);
    })
  )
  .patch(
    asyncHandler(async (req, res) => {
      const result = await netWorthCategoryTable.updateNetWorthCategory(
        req.body,
        req.sessionID
      );
      res.send(result);
    })
  )
  .delete(
    asyncHandler(async (req, res) => {
      if (req.body?.id === undefined || isNaN(req.body?.id))
        throw new ApiError(400, "Invalid net worth category ID provided.");

      const result = await netWorthCategoryTable.deleteNetWorthCategory(
        req.body?.id,
        req.sessionID
      );

      if (result.affectedRows === 0)
        throw new ApiError(400, "Net worth category not found.");

      res.send(result);
    })
  );

module.exports = router;
