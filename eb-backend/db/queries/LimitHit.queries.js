// The app's limits people ran into on the hosted households
// (docs/code/usage.md, "Limits"). Written with querySql, so no SSE events. The
// households' admin page reads the table itself (readUsage in
// scripts/households.mjs).
const { querySql } = require("../db");
const ApiError = require("../../utils/ApiError");
const { pickColumns } = require("../../utils/pickColumns");

// Days a limit is kept: the website's Privacy page promises it
const KEEP_DAYS = 90;
// Everything that can be counted, as the admin page shows it, so nothing that
// someone typed or picked fits. The same as in eb-frontend/src/utils/limits.js
const LIMITS = [
  "Assistant: too many files",
  "Assistant: a file that's too big",
  "Assistant: a PDF",
  "Assistant: a spreadsheet that isn't a CSV file",
  "Assistant: a Word document",
  "Assistant: a picture it can't read",
  "Assistant: another kind of file",
  "Import: a file without transactions it can read",
  "Import: too many transactions at once",
  "Budget Config: a formula with a range",
  "Pasting: more rows than fit on the page",
];

const known = (value) => {
  if (!LIMITS.includes(value)) throw new ApiError(400, "limit must be one of the app's limits.");
  return value;
};

/** The limit someone ran into, from the browser's { limit } */
const limitFromBody = (body) => pickColumns(body, { limit: known }, { required: ["limit"] }).limit;

const addLimit = (limit) =>
  querySql(
    `INSERT INTO limitHit (hitDate, reached, lastHitAt) VALUES (CURDATE(), ?, NOW())
     ON DUPLICATE KEY UPDATE times = times + 1, lastHitAt = NOW();`,
    [limit],
  );

const forgetOldLimits = () =>
  querySql("DELETE FROM limitHit WHERE hitDate <= CURDATE() - INTERVAL ? DAY;", [KEEP_DAYS]);

module.exports = { LIMITS, limitFromBody, addLimit, forgetOldLimits };
