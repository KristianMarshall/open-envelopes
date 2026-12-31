// What broke on the hosted households (docs/code/usage.md, "Errors"). Written
// with querySql, so no SSE events. The households' admin page reads the table
// itself (readUsage in scripts/households.mjs).
const { querySql } = require("../db");
const ApiError = require("../../utils/ApiError");
const { pickColumns } = require("../../utils/pickColumns");
const { page } = require("./PageVisit.queries");

// Days an error is kept: the website's Privacy page promises it
const KEEP_DAYS = 90;
// "TypeError", "ER_DATA_TOO_LONG", "AI_APICallError 429"
const TYPE = /^[A-Za-z_]\w{0,49}( \d{3})?$/;
// Up to three places in the code, the innermost first: "Dashboard-B1x.js:2:310 < index-C4.js:9:8"
const PLACE = /^[\w./-]+:\d+:\d+( < [\w./-]+:\d+:\d+){0,2}$/;
const MAX_PLACE = 300;
const VERSION = /^\d+\.\d+\.\d+$/;

/** An error's parts as they may be kept: anything that isn't what it should be could be text */
const cleanError = ({ type, place, version }) => ({
  type: TYPE.test(type) ? type : "Unknown",
  place: PLACE.test(place) && place.length <= MAX_PLACE ? place : "",
  version: VERSION.test(version) ? version : "",
});

const text = (value, name) => {
  if (typeof value !== "string") throw new ApiError(400, `${name} must be text.`);
  return value;
};

/** { page, type, place, version } of a page that crashed, from the browser */
const crashFromBody = (body) => {
  const crash = pickColumns(body, { page, type: text, place: text, version: text }, { required: ["page"] });
  return { page: crash.page, ...cleanError(crash) };
};

/** Counts one error. `kind` is "page", "server" or "assistant". */
const addError = ({ kind, page, type, place, version }) =>
  querySql(
    `INSERT INTO appError (errorDate, kind, page, type, place, version, lastErrorAt) VALUES (CURDATE(), ?, ?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE times = times + 1, lastErrorAt = NOW();`,
    [kind, page, type, place, version],
  );

const forgetOldErrors = () =>
  querySql("DELETE FROM appError WHERE errorDate <= CURDATE() - INTERVAL ? DAY;", [KEEP_DAYS]);

module.exports = { cleanError, crashFromBody, addError, forgetOldErrors };
