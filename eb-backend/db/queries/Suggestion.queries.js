// Suggested transactions: how far ahead they look and what was said no to
// (docs/features/suggested-transactions.md). The suggestions themselves are
// worked out in the browser (Pages/Transactions/suggestions.js).
const { querySql } = require("../db");
const { pickColumns, date, integer, nullable, text } = require("../../utils/pickColumns");

const refusal = {
  suggestionKey: text(300, { allowEmpty: false }),
  // null: never suggest it
  suggestionDate: nullable(date),
};

/** Reads a refusal to save from a request body */
const refusalFromBody = (body) =>
  pickColumns(
    body,
    { ...refusal, suggestionName: text(255) },
    { required: ["suggestionKey", "suggestionDate", "suggestionName"] },
  );

/** Reads which refusal to take back from a request body */
const refusalToDelete = (body) =>
  pickColumns(body, refusal, { required: ["suggestionKey", "suggestionDate"] });

/** Reads how far ahead to look from a request body */
const daysAheadFromBody = (body) =>
  pickColumns(body, { daysAhead: integer(0, 31) }, { required: ["daysAhead"] }).daysAhead;

async function getSuggestionSettings() {
  const [[settings], refusals] = await Promise.all([
    querySql(`SELECT suggestDaysAhead FROM appSettings WHERE appSettingsID = 1;`),
    querySql(
      `SELECT suggestionKey, suggestionDate, suggestionName FROM suggestionRefusal ORDER BY suggestionName;`,
    ),
  ]);
  return { daysAhead: settings.suggestDaysAhead, refusals };
}

const setDaysAhead = (daysAhead) =>
  querySql(`UPDATE appSettings SET suggestDaysAhead = ? WHERE appSettingsID = 1;`, [daysAhead]);

const addRefusal = ({ suggestionKey, suggestionDate, suggestionName }) =>
  querySql(
    `INSERT INTO suggestionRefusal (suggestionKey, suggestionDate, suggestionName) VALUES (?, ?, ?);`,
    [suggestionKey, suggestionDate, suggestionName],
  );

const deleteRefusal = ({ suggestionKey, suggestionDate }) =>
  querySql(`DELETE FROM suggestionRefusal WHERE suggestionKey = ? AND suggestionDate <=> ?;`, [
    suggestionKey,
    suggestionDate,
  ]);

module.exports = {
  refusalFromBody,
  refusalToDelete,
  daysAheadFromBody,
  getSuggestionSettings,
  setDaysAhead,
  addRefusal,
  deleteRefusal,
};
