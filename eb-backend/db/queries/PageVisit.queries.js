// Usage analytics on the hosted households (docs/code/usage.md): how often each
// user opened each page, per day. Written with querySql, so no SSE events. The
// households' admin page reads the table itself (readUsage in
// scripts/households.mjs).
const { querySql } = require("../db");
const ApiError = require("../../utils/ApiError");
const { localToday } = require("../../utils/common");
const { pickColumns } = require("../../utils/pickColumns");

// Days a visit is kept; the Privacy page and docs/code/usage.md say so too
const KEEP_DAYS = 90;
// Only a page's name fits: words, and "Settings > Accounts". Never an address,
// which could hold an ID or something typed
const PAGE = /^[A-Za-z]+( (> )?[A-Za-z]+)*$/;
const MAX_PAGE = 60;

/** Checks a page's name (a pickColumns check) */
const page = (value) => {
  if (typeof value !== "string" || value.length > MAX_PAGE || !PAGE.test(value))
    throw new ApiError(400, "page must be a page's name.");
  return value;
};

/** { page, today } from the browser's visit; `today` is the user's local date */
const visitFromBody = (body) => pickColumns(body, { page, today: localToday }, { required: ["page", "today"] });

/** Counts one visit */
const addVisit = (userID, { page, today }) =>
  querySql(
    `INSERT INTO pageVisit (visitDate, userID, page, lastVisitAt) VALUES (?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE visits = visits + 1, lastVisitAt = NOW();`,
    [today, userID, page],
  );

const forgetOldVisits = () =>
  querySql("DELETE FROM pageVisit WHERE visitDate <= CURDATE() - INTERVAL ? DAY;", [KEEP_DAYS]);

module.exports = { visitFromBody, addVisit, forgetOldVisits, page };
