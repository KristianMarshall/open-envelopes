const express = require("express");
const router = express.Router();
const { transactionTable } = require("../db/queries/index.js");
const ApiError = require("../utils/ApiError.js");

router
  .route("/transaction")
  .get(async (req, res, next) => {
    try {
      const result = await transactionTable.getTransactions(
        req.query.page && parseInt(req.query.page),
        req.query.take && parseInt(req.query.take)
      );
      res.send(result);
    } catch (error) {
      next(error);
    }
  })
  .post(async (req, res, next) => {
    try {
      const result = await transactionTable.createTransaction(req.body);
      res.send(result);
    } catch (error) {
      next(error);
    }
  })
  .patch(async (req, res, next) => {
    try {
      const result = await transactionTable.updateTransaction(req.body);
      res.send(result);
    } catch (error) {
      next(error);
    }
  })
  .delete(async (req, res, next) => {
    try {
      if (req.body.id === undefined || isNaN(req.body.id))
        throw new ApiError(400, "Invalid transaction ID provided.");

      const result = await transactionTable.deleteTransaction(req.body.id);

      if (result.affectedRows === 0)
        throw new ApiError(400, "Transaction not found.");

      res.send(result);
    } catch (error) {
      next(error);
    }
  });

module.exports = router;
