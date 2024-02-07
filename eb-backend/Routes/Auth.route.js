const express = require("express");
const router = express.Router();
const { accountTable } = require("../db/queries/index.js");
const { asyncHandler } = require("../Middleware");

router.use("/login", router);

router
  .route("/")
  .get(
    asyncHandler(async (req, res) => {
      const accounts = await accountTable.getAccounts(
        req.query?.filterDeleted === "true"
      );
      res.send(accounts);
    })
  )
  .post(
    asyncHandler(async (req, res) => {
      const newAccount = await accountTable.createAccount(req.body);
      res.send(newAccount);
    })
  );

module.exports = router;
