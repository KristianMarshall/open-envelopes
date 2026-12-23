// Empties the whole budget when its last person deletes their account
// (docs/features/account-deletion.md): every row of every table goes, sign-ins
// and MCP tokens included, and the starting rows come back. Rows are deleted
// one table at a time instead of dropping the database, so it all happens in
// the caller's transaction or not at all. New users get IDs that were never
// used, so nothing left over from an old one can match them.
const fs = require("fs");
const path = require("path");
const { querySql } = require("./db");

// What the schema is, not what is in the budget
const KEEP = ["migrations", "schemaVersion"];

const startingRows = fs
  .readFileSync(path.join(__dirname, "startingRows.sql"), "utf8")
  .split(/;\s*$/m)
  .filter((statement) => statement.trim());

/** @param connection - A transactionWrapper's connection */
async function emptyBudget(connection) {
  const tables = await querySql(
    `SELECT TABLE_NAME AS name FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE' AND TABLE_NAME NOT IN (?);`,
    [KEEP],
    connection,
  );
  // Every table is emptied, so their order doesn't matter
  await querySql("SET FOREIGN_KEY_CHECKS = 0;", [], connection);
  try {
    for (const { name } of tables) await querySql("DELETE FROM ??;", [name], connection);
  } finally {
    await querySql("SET FOREIGN_KEY_CHECKS = 1;", [], connection);
  }
  for (const statement of startingRows) await querySql(statement, [], connection);
}

module.exports = { emptyBudget };
