const { DateTime } = require("luxon");
const ApiError = require("./ApiError");

/**
 * Reads a boolean from a request body. MySQL booleans come back as 0 and 1,
 * so those count too.
 *
 * @param {*} value
 * @returns {boolean|undefined} undefined when the value isn't a boolean
 */
const toBoolean = (value) => {
  if (value === true || value === 1) return true;
  if (value === false || value === 0) return false;
  return undefined;
};

/**
 * Reads a row ID from a request. Accepts a positive integer, or a string of
 * digits (as from a query string); null, booleans, decimals, zero, negative
 * numbers and other strings are refused.
 *
 * @param {*} value
 * @param {string} message - The error message when the value isn't an ID
 * @returns {number} The ID
 * @throws {ApiError} 400 when the value isn't a positive integer
 */
const parseId = (value, message = "Invalid ID provided.") => {
  const id =
    typeof value === "number"
      ? value
      : typeof value === "string" && /^\d+$/.test(value.trim())
        ? Number(value)
        : NaN;
  if (!Number.isSafeInteger(id) || id < 1) throw new ApiError(400, message);
  return id;
};

/**
 * Reads a list of row IDs from a request body (for bulk requests): a
 * non-empty array of at most `max` IDs, each valid for `parseId`, none twice.
 *
 * @param {*} value
 * @param {string} message - The error message for any problem with the list
 * @param {number} [max=500]
 * @returns {number[]} The IDs
 * @throws {ApiError} 400 when the list is missing, empty, too long, has an invalid ID or a duplicate
 */
const parseIdList = (value, message = "Invalid IDs provided.", max = 500) => {
  if (!Array.isArray(value) || value.length === 0 || value.length > max)
    throw new ApiError(400, message);
  const ids = value.map((id) => parseId(id, message));
  if (new Set(ids).size !== ids.length) throw new ApiError(400, message);
  return ids;
};

/**
 * Reads a calendar date (`yyyy-MM-dd`) from a request, e.g. the date on the
 * user's own clock. Anything else, including a full timestamp or a date that
 * doesn't exist (2022-02-30), is refused.
 *
 * @param {*} value
 * @param {string} message - The error message when the value isn't a date
 * @returns {string} The date, as given
 * @throws {ApiError} 400 when the value isn't a valid `yyyy-MM-dd` date
 */
const parseISODate = (value, message = "Invalid date provided.") => {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !DateTime.fromFormat(value, "yyyy-MM-dd", { zone: "utc" }).isValid
  )
    throw new ApiError(400, message);
  return value;
};

/**
 * Reads the user's local date from a request or the chat, which must be
 * within a day of the server's date (time zones differ, clocks don't).
 *
 * @param {*} value
 * @returns {string} The date, as given
 * @throws {ApiError} 400 when it isn't a date, or isn't about today
 */
const localToday = (value) => {
  const message = "Enter today's local date.";
  const today = parseISODate(value, message);
  const now = DateTime.now();
  const earliest = now.minus({ days: 1 }).toISODate();
  const latest = now.plus({ days: 1 }).toISODate();
  if (today < earliest || today > latest) throw new ApiError(400, message);
  return today;
};

module.exports = {
  parseId,
  parseIdList,
  parseISODate,
  localToday,
  toBoolean,
};
