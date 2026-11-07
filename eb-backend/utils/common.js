const ApiError = require("./ApiError");

const rotateArray = (arr, count) => {
  const len = arr.length;
  arr.push(...arr.splice(0, ((-count % len) + len) % len));
  return arr;
};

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

module.exports = {
  rotateArray,
  parseId,
  toBoolean,
};
