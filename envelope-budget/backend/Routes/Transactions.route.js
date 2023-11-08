const express = require("express");
const router = express.Router();
const queries = require("../db/queries.js");
const { transactionTable } = require("../db/queries/index.js");

router.get("/transaction", async (req, res, next) => {
  try {
    const transactions = await transactionTable.getTransactions(
      req.query.page && parseInt(req.query.page),
      req.query.take && parseInt(req.query.take)
    );
    res.send(transactions);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
