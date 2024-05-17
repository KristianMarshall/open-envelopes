const { querySql, tableInsert, tableUpdate, tableDelete } = require("../db");

const tableName = "netWorthCategory";

function getNetWorthCategory() {
  return querySql(`
  SELECT 
    nwC.netWorthCatID,
    nwC.netWorthCatName,
    nwC.netWorthCatHidden,
    nwC.netWorthCatDeleted,
  CASE
      WHEN MAX(CASE WHEN nw.netWorthAmt > 0 THEN 1 ELSE 0 END) = 1 
           AND MAX(CASE WHEN nw.netWorthAmt < 0 THEN 1 ELSE 0 END) = 1 THEN 'both'
      WHEN MAX(CASE WHEN nw.netWorthAmt > 0 THEN 1 ELSE 0 END) = 1 THEN 'asset'
      WHEN MAX(CASE WHEN nw.netWorthAmt < 0 THEN 1 ELSE 0 END) = 1 THEN 'debt'
      ELSE 'none'
      END AS netWorthCatType
    FROM
      netWorthCategory nwC
    LEFT JOIN
      netWorth nw ON nwC.netWorthCatID = nw.netWorthCatID
    GROUP BY nwC.netWorthCatID, nwC.netWorthCatName
    ORDER BY nwC.netWorthCatName;`);
}

function createNetWorthCategory(transaction, triggeringSessionID) {
  return tableInsert(tableName, transaction, triggeringSessionID);
}

function updateNetWorthCategory(transaction, triggeringSessionID) {
  return tableUpdate(
    tableName,
    transaction,
    "netWorthCatID",
    triggeringSessionID
  );
}

function deleteNetWorthCategory(id, triggeringSessionID) {
  return tableDelete(tableName, "netWorthCatID", id, triggeringSessionID);
}

module.exports = {
  getNetWorthCategory,
  createNetWorthCategory,
  updateNetWorthCategory,
  deleteNetWorthCategory,
};
