const express = require("express");
const router = express.Router();
const queries = require("../db/queries.js");

router.get("/transactions", async (req, res) => {
  try {
    const transactions = await queries.getTransactions();
    res.send(transactions);
  } catch (error) {
    console.error(error);
    res.status(500).send("Internal Server Error");
  }
});

module.exports = router;
