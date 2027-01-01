const express = require("express");
const router = express.Router();
const { netWorthTable, netWorthCategoryTable, loanTable } = require("../db/queries");
const ApiError = require("../utils/ApiError");
const { parseId } = require("../utils/common");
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
        req.eventSourceID
      );
      res.send(result);
    })
  )
  .patch(
    asyncHandler(async (req, res) => {
      const result = await netWorthTable.updateNetWorthTransaction(
        req.body,
        req.eventSourceID
      );
      res.send(result);
    })
  )
  .delete(
    asyncHandler(async (req, res) => {
      const id = parseId(
        req.body?.id,
        "Invalid net worth transaction ID provided."
      );

      const result = await netWorthTable.deleteNetWorthTransaction(
        id,
        req.eventSourceID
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
        req.eventSourceID
      );
      res.send(result);
    })
  )
  .patch(
    asyncHandler(async (req, res) => {
      const result = await netWorthCategoryTable.updateNetWorthCategory(
        req.body,
        req.eventSourceID
      );
      res.send(result);
    })
  )
  .delete(
    asyncHandler(async (req, res) => {
      const id = parseId(
        req.body?.id,
        "Invalid net worth category ID provided."
      );

      const result = await netWorthCategoryTable.deleteNetWorthCategory(
        id,
        req.eventSourceID
      );

      if (result.affectedRows === 0)
        throw new ApiError(400, "Net worth category not found.");

      res.send(result);
    })
  );

router
  .route("/networth/loan")
  .get(
    asyncHandler(async (_req, res) => {
      res.send(await loanTable.getLoans());
    })
  )
  .post(
    asyncHandler(async (req, res) => {
      res.send(await loanTable.createLoan(req.body, req.eventSourceID));
    })
  )
  .patch(
    asyncHandler(async (req, res) => {
      res.send(await loanTable.updateLoan(req.body, req.eventSourceID));
    })
  )
  .delete(
    asyncHandler(async (req, res) => {
      const id = parseId(req.body?.netWorthCatID, "Invalid loan ID provided.");
      const result = await loanTable.deleteLoan(id, req.eventSourceID);
      if (result.affectedRows === 0) throw new ApiError(400, "Loan not found.");
      res.send(result);
    })
  );

module.exports = router;
