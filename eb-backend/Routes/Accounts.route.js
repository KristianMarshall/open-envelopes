const express = require("express");
const router = express.Router();
const { accountTable } = require("../db/queries/index.js");
const { asyncHandler } = require("../Middleware");
const { localToday } = require("../utils/common");

router.use("/account", router);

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
      const newAccount = await accountTable.createAccount(
        req.body,
        req.eventSourceID
      );
      res.send(newAccount);
    })
  )
  .patch(
    asyncHandler(async (req, res) => {
      const updatedAccount = await accountTable.updateAccount(
        req.body,
        req.eventSourceID
      );
      res.send(updatedAccount);
    })
  )
  .delete(
    asyncHandler(async (req, res) => {
      const deletedAccount = await accountTable.deleteAccount(
        req.body?.id,
        req.body?.today,
        req.eventSourceID
      );
      res.send(deletedAccount);
    })
  );

// The getting-started checklist's starter accounts, into a budget with none;
// `today` is the user's local date, the accounts' start
router.post(
  "/starter",
  asyncHandler(async (req, res) => {
    const accounts = await accountTable.createStarterAccounts(
      localToday(req.body?.today),
      req.eventSourceID
    );
    res.send(accounts);
  })
);

router.get(
  "/balance",
  asyncHandler(async (req, res) => {
    const filterHidden = req.query.filterHidden === "true";
    const accounts = await accountTable.getAccountBalance(filterHidden);
    res.send(accounts);
  })
);

router.get(
  "/settings",
  asyncHandler(async (req, res) => {
    const accounts = await accountTable.getSettings();
    res.send(accounts);
  })
);

module.exports = router;
