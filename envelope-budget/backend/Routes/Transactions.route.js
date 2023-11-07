const express = require("express");
const router = express.Router();
const queries = require("../db/queries.js");

router.get("/transactions", async (req, res) => {
  const transactions = await queries.getTransactionTableData(1, 100);
  res.send(transactions);
});

module.exports = router;
