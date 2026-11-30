const { querySql } = require("../db");

/**
 * The install's own settings (appSettings, one row):
 * { updateCheck, autoUpdate, timeZone, assistantWebSearch }. A null
 * autoUpdate means the setup's answer, AUTO_UPDATE ("1" is on); timeZone is
 * null until a browser reported one.
 */
async function getAppSettings() {
  const [row] = await querySql(
    `SELECT updateCheck, autoUpdate, timeZone, assistantWebSearch FROM appSettings WHERE appSettingsID = 1;`,
  );
  return {
    updateCheck: Boolean(row?.updateCheck ?? true),
    autoUpdate: row?.autoUpdate == null ? process.env.AUTO_UPDATE === "1" : Boolean(row.autoUpdate),
    timeZone: row?.timeZone ?? null,
    assistantWebSearch: Boolean(row?.assistantWebSearch ?? true),
  };
}

const SETTING_COLUMNS = ["updateCheck", "autoUpdate", "timeZone", "assistantWebSearch"];

/** Saves the settings named in `changes` (any of SETTING_COLUMNS) */
function updateAppSettings(changes) {
  const names = SETTING_COLUMNS.filter((name) => changes[name] !== undefined);
  return querySql(
    `UPDATE appSettings SET ${names.map((name) => `${name} = ?`).join(", ")} WHERE appSettingsID = 1;`,
    names.map((name) => changes[name]),
  );
}

function getTimeOptions() {
  const query = `SELECT * FROM timeOptions ORDER BY timeOpLength ASC;`;
  return querySql(query);
}

module.exports = {
  getAppSettings,
  updateAppSettings,
  getTimeOptions,
};
