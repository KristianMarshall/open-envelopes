// Argument pieces the assistant's tools share, so a bad date or ID is refused
// with the same rules as the API (parseISODate, parseId) and a clear message.
const { z } = require("zod");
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

module.exports = { z, isoDate, rowID, limit };
