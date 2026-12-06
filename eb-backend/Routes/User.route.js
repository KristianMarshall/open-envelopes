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

// The signed-in user's colours (Settings > Display and updates)
router.route("/theme").patch(
  asyncHandler(async (req, res) => {
    const row = userTable.themeFromBody(req.body);
    res.send(await userTable.setUserTheme(req.user.userID, row));
  })
);

// The signed-in user's getting-started flags: opened once, hidden, welcomed
router.route("/getting-started").patch(
  asyncHandler(async (req, res) => {
    const row = userTable.gettingStartedFromBody(req.body);
    res.send(await userTable.setGettingStarted(req.user.userID, row));
  })
);

module.exports = router;
