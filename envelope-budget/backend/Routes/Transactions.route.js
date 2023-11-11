const express = require("express");
const router = express.Router();
const queries = require("../db/queries.js");
const { transactionTable } = require("../db/queries/index.js");

router
  .route("/transaction")
  .get(async (req, res, next) => {
    try {
      const transactions = await transactionTable.getTransactions(
        req.query.page && parseInt(req.query.page),
        req.query.take && parseInt(req.query.take)
      );
      res.send(transactions);
    } catch (error) {
      next(error);
    }
  })
  .post(async (req, res, next) => {
    try {
      const transaction = await transactionTable.createTransaction(req.body);
      res.send(transaction);
    } catch (error) {
      next(error);
    }
  })
  .patch(async (req, res, next) => {
    try {
      const transaction = await transactionTable.updateTransaction(req.body);
      res.send(transaction);
    } catch (error) {
      next(error);
    }
  });

module.exports = router;
