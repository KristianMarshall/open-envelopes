const express = require("express");
const router = express.Router();
const { accountTable } = require("../db/queries/index.js");
const { asyncHandler } = require("../Middleware");

router.get(
  "/account",
  asyncHandler(async (req, res) => {
    const accounts = await accountTable.getAccounts();
    res.send(accounts);
  })
);

router.get(
  "/accountBalance",
  asyncHandler(async (req, res) => {
    const accounts = await accountTable.getAccountBalance();
    res.send(accounts);
  })
);

module.exports = router;
