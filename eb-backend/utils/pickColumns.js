const ApiError = require("./ApiError");
const { parseId, parseISODate, toBoolean } = require("./common");

/**
 * Reads a table row from a request body: keeps the keys that are in
 * `columns`, checks each value with its column's check and drops every other
 * key (grid-only fields such as `newRow`, and columns the server manages).
 * A key that is missing or `undefined` is left out, so a PATCH changes only
 * what it names.
 *
 * @param {*} body - The request body.
 * @param {Object<string, Function>} columns - A check per column the client
 *   may set (see the checks below). A check gets `(value, name)` and returns
 *   the value to store, or throws an ApiError.
 * @param {Object} [options]
 * @param {string[]} [options.required] - Columns that must be present (POST).
 * @returns {Object} The row, with only known columns.
 * @throws {ApiError} 400 when the body isn't an object, a required column is
 *   missing or a value is invalid.
 */
function pickColumns(body, columns, { required = [] } = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new ApiError(400, "Invalid request body.");

  const row = {};
  for (const [name, check] of Object.entries(columns)) {
    if (body[name] === undefined) {
      if (required.includes(name))
        throw new ApiError(400, `${name} is required.`);
      continue;
    }
    row[name] = check(body[name], name);
  }
  return row;
}

// --- Checks ---------------------------------------------------------------

/** A row ID (see parseId). */
const id = (value, name) =>
  parseId(value, `${name} must be a positive integer.`);

/** A calendar date, `yyyy-MM-dd` (see parseISODate). */
const date = (value, name) =>
  parseISODate(value, `${name} must be a date (yyyy-MM-dd).`);

/**
 * A money amount for a DECIMAL(digits, 2) column: a finite number (or a
 * string holding one) that fits the column.
 */
const amount =
  (digits = 8) =>
  (value, name) => {
    const number =
      typeof value === "string" && value.trim() !== "" ? Number(value) : value;
    if (typeof number !== "number" || !Number.isFinite(number))
      throw new ApiError(400, `${name} must be a number.`);
    if (Math.abs(number) >= 10 ** (digits - 2))
      throw new ApiError(400, `${name} is too large.`);
    return number;
  };

/**
 * A flag: true, false, 1 or 0. Returned as given, so the row in the SSE event
 * holds what the client sent.
 */
const flag = (value, name) => {
  if (toBoolean(value) === undefined)
    throw new ApiError(400, `${name} must be true or false.`);
  return value;
};

/** Text of at most `max` characters; `allowEmpty: false` for names. */
const text =
  (max = 255, { allowEmpty = true } = {}) =>
  (value, name) => {
    if (typeof value !== "string" || value.length > max)
      throw new ApiError(400, `${name} must be text of at most ${max} characters.`);
    if (!allowEmpty && value.trim() === "")
      throw new ApiError(400, `${name} can't be empty.`);
    return value;
  };

/** A whole number from `min` to `max`. */
const integer = (min, max) => (value, name) => {
  if (!Number.isInteger(value) || value < min || value > max)
    throw new ApiError(400, `${name} must be a whole number from ${min} to ${max}.`);
  return value;
};

/** Lets a column be cleared with `null`; other values go to `check`. */
const nullable = (check) => (value, name) =>
  value === null ? null : check(value, name);

module.exports = {
  pickColumns,
  id,
  date,
  amount,
  flag,
  text,
  integer,
  nullable,
};
