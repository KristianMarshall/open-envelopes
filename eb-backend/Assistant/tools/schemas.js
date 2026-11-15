// Argument pieces the assistant's tools share, so a bad date or ID is refused
// with the same rules as the API (parseISODate, parseId) and a clear message.
const { z } = require("zod");
const ApiError = require("../../utils/ApiError");
const { parseId, parseISODate } = require("../../utils/common");

const passes = (check) => (value) => {
  try {
    check(value);
    return true;
  } catch (_error) {
    return false;
  }
};

const isoDate = (what) =>
  z
    .string()
    .refine(passes(parseISODate), `${what} must be a real date as yyyy-MM-dd.`);

const rowID = (what) =>
  z.number().refine(passes(parseId), `${what} must be a positive whole number.`);

const limit = z
  .number()
  .int()
  .min(1)
  .max(200)
  .optional()
  .describe("Most rows to return (default 50, at most 200).");

// Every write tool's first argument: one plain sentence for the approval card
const summary = z
  .string()
  .min(1)
  .max(300)
  .describe(
    "One plain sentence telling the user what this change does, with the " +
      'amounts, names and dates in it, e.g. "Add a $40.00 transaction at ' +
      'Costco from Groceries on 2022-12-20". Shown to the user to approve.'
  );

// A delete that matched no row is an error, as in the API's routes
const assertDeleted = (result, what) => {
  if (result.affectedRows === 0) throw new ApiError(400, `${what} not found.`);
  return { deleted: true };
};

module.exports = { z, isoDate, rowID, limit, summary, assertDeleted };
