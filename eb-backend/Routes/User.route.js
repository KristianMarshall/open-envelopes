const express = require("express");
const router = express.Router();
const { userTable } = require("../db/queries/index.js");
const { asyncHandler } = require("../Middleware");

router.use("/user", router);

router.route("/").get(
  asyncHandler(async (req, res) => {
    const user = await userTable.getUser(req.user.userID);
    res.send(user);
  })
);

module.exports = router;
