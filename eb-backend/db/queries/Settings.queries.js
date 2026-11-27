const { querySql } = require("../db");

/** The install's own settings (appSettings, one row), e.g. { updateCheck: true } */
async function getAppSettings() {
  const [row] = await querySql(`SELECT updateCheck FROM appSettings WHERE appSettingsID = 1;`);
  return { updateCheck: Boolean(row?.updateCheck ?? true) };
}

/** Turns the daily check for a newer version on or off */
function setUpdateCheck(enabled) {
  return querySql(`UPDATE appSettings SET updateCheck = ? WHERE appSettingsID = 1;`, [enabled ? 1 : 0]);
}

function getTimeOptions() {
  const query = `SELECT * FROM timeOptions ORDER BY timeOpLength ASC;`;
  return querySql(query);
}

module.exports = {
  getAppSettings,
  setUpdateCheck,
  getTimeOptions,
};
