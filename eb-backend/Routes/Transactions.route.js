const express = require("express");
const router = express.Router();
const { transactionTable } = require("../db/queries");
const ApiError = require("../utils/ApiError");
const { asyncHandler } = require("../Middleware");

router
  .route("/transaction")
  .get(
    asyncHandler(async (req, res) => {
      const result = await transactionTable.getTransactions(
        req.query.page && parseInt(req.query.page),
        req.query.take && parseInt(req.query.take)
      );
      res.send(result);
    })
  )
  .post(
    asyncHandler(async (req, res) => {
      const result = await transactionTable.createTransaction(
        req.body,
        req.sessionID
      );
      res.send(result);
    })
  )
  .patch(
    asyncHandler(async (req, res) => {
      const result = await transactionTable.updateTransaction(
        req.body,
        req.sessionID
      );
      res.send(result);
    })
  )
  .delete(
    asyncHandler(async (req, res) => {
      if (req.body?.id === undefined || isNaN(req.body?.id))
        throw new ApiError(400, "Invalid transaction ID provided.");

      const result = await transactionTable.deleteTransaction(
        req.body?.id,
        req.sessionID
      );

      if (result.affectedRows === 0)
        throw new ApiError(400, "Transaction not found.");

      res.send(result);
    })
  );

module.exports = router;
