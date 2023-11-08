const express = require("express");
const router = express.Router();
const queries = require("../db/queries.js");
const { transactionsDb } = require("../db/queries/index.js");

router.get("/transactions", async (req, res) => {
  const transactions = await queries.getTransactionTableData(1, 100);
  res.send(transactions);
});

//TODO: Going to replace the above route with this one
router.get("/transaction", async (req, res, next) => {
  try {
    const transactions = await transactionsDb.getTransactions(
      req.query.page ? parseInt(req.query.page) : undefined,
      req.query.take ? parseInt(req.query.take) : undefined
    );
    res.send(transactions);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
