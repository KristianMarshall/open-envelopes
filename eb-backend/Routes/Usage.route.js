// Usage analytics (docs/code/usage.md). POST /api/usage { page, today } counts
// a visit to a page for the signed-in user, only where USAGE_ANALYTICS is set
// (the hosted households). Answers { enabled }, so the browser stops asking an
// install that doesn't count.
const express = require("express");
const router = express.Router();
const { asyncHandler } = require("../Middleware");
const { pageVisitTable } = require("../db/queries");

router.post(
  "/usage",
  asyncHandler(async (req, res) => {
    const visit = pageVisitTable.visitFromBody(req.body);
    const enabled = Boolean(process.env.USAGE_ANALYTICS);
    if (enabled) await pageVisitTable.addVisit(req.user.userID, visit);
    res.json({ enabled });
  }),
);

module.exports = router;
