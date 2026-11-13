const express = require("express");
const router = express.Router();
const { transactionTable } = require("../db/queries");
const ApiError = require("../utils/ApiError");
const { parseId, parseIdList } = require("../utils/common");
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
        transactionTable.transactionFromBody(req.body, true),
        req.eventSourceID
      );
      res.send(result);
    })
  )
  .patch(
    asyncHandler(async (req, res) => {
      const result = await transactionTable.updateTransaction(
        transactionTable.transactionFromBody(req.body, false),
        req.eventSourceID
      );
      res.send(result);
    })
  )
  .delete(
    asyncHandler(async (req, res) => {
      // { ids: [...] } deletes several in one go (all or nothing)
      if (req.body?.ids !== undefined) {
        const ids = parseIdList(
          req.body.ids,
          "Invalid transaction IDs provided."
        );
        res.send(
          await transactionTable.deleteTransactions(ids, req.eventSourceID)
        );
        return;
      }

      const id = parseId(req.body?.id, "Invalid transaction ID provided.");

      const result = await transactionTable.deleteTransaction(
        id,
        req.eventSourceID
      );

      if (result.affectedRows === 0)
        throw new ApiError(400, "Transaction not found.");

      res.send(result);
    })
  );

module.exports = router;
