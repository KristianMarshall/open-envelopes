// Usage analytics (docs/code/usage.md). POST /api/usage { page, today } counts
// a visit to a page for the signed-in user, only where USAGE_ANALYTICS is set
// (the hosted households). Answers { enabled }, so the browser stops asking an
// install that doesn't count. POST /api/usage/crash { page, type, place, version }
// counts a page that crashed, and POST /api/usage/limit { limit } one of the
// app's limits that someone ran into.
const express = require("express");
const router = express.Router();
const { asyncHandler } = require("../Middleware");
const { pageVisitTable, appErrorTable, limitHitTable } = require("../db/queries");

router.post(
  "/usage",
  asyncHandler(async (req, res) => {
    const visit = pageVisitTable.visitFromBody(req.body);
    const enabled = Boolean(process.env.USAGE_ANALYTICS);
    if (enabled) await pageVisitTable.addVisit(req.user.userID, visit);
    res.json({ enabled });
  }),
);

router.post(
  "/usage/crash",
  asyncHandler(async (req, res) => {
    const crash = appErrorTable.crashFromBody(req.body);
    const enabled = Boolean(process.env.USAGE_ANALYTICS);
    if (enabled) await appErrorTable.addError({ kind: "page", ...crash });
    res.json({ enabled });
  }),
);

router.post(
  "/usage/limit",
  asyncHandler(async (req, res) => {
    const limit = limitHitTable.limitFromBody(req.body);
    const enabled = Boolean(process.env.USAGE_ANALYTICS);
    if (enabled) await limitHitTable.addLimit(limit);
    res.json({ enabled });
  }),
);

module.exports = router;
