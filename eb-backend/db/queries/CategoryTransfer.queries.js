const ApiError = require("../../utils/ApiError");
const { parseId, parseISODate } = require("../../utils/common");
const { paydaysBefore } = require("../../utils/paydays");
const {
  querySql,
  tableInsert,
  tableUpdate,
  tableDelete,
  tableDeleteMany,
  transactionWrapper,
  autoCatTransferSQL,
} = require("../db");
const {
  pickColumns,
  id,
  date,
  amount,
  flag,
  text,
  nullable,
  integer,
} = require("../../utils/pickColumns");

const tableName = "categoryTransfer";

// What a client may set (see pickColumns); anything else in a body is dropped
const columns = {
  catTranID: id,
  catTranDate: date,
  catTranAmt: amount(8),
  fromCategoryID: id,
  toCategoryID: id,
  catTranMemo: nullable(text(255)),
  // Which paycheque of the month a Got Paid transfer belongs to; sent back
  // when an undo re-creates one
  catTranAutoTran: nullable(integer(0, 127)),
  catTranExtra: flag,
};

/**
 * Reads a transfer from a request body. A new one needs its date, amount and
 * both envelopes, and may carry its old catTranID (undoing a delete); an
 * update needs its catTranID.
 */
const catTransferFromBody = (body, isNew) =>
  pickColumns(body, columns, {
    required: isNew
      ? ["catTranDate", "catTranAmt", "fromCategoryID", "toCategoryID"]
      : ["catTranID"],
  });

function getCatTransfers(page, take) {
  let values;
  let limit = "";
  if (page !== undefined || take !== undefined) {
    // page counts from 0; a negative one made a bad LIMIT (a 500)
    const valid =
      Number.isInteger(page) && page >= 0 && Number.isInteger(take) && take > 0;
    if (valid) {
      limit = "LIMIT ?, ?";
      values = [page * take, take];
    } else {
      throw new ApiError(400, "Invalid page or take value.");
    }
  }

  const query = `SELECT * FROM ${tableName} 
                ORDER BY catTranDate DESC, catTranID DESC
                ${limit};`;

  return querySql(query, values);
}

/**
 * Finds envelope transfers for the assistant: newest first, at most `limit`
 * rows (default 50, max 200). `categoryID` matches transfers into or out of
 * that envelope. `matched` and `total` cover every match.
 */
async function findCatTransfers({ from, to, categoryID, limit = 50 } = {}) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 200)
    throw new ApiError(400, "limit must be a whole number from 1 to 200.");
  const where = [];
  const values = [];
  if (from !== undefined) {
    where.push("cT.catTranDate >= ?");
    values.push(parseISODate(from));
  }
  if (to !== undefined) {
    where.push("cT.catTranDate <= ?");
    values.push(parseISODate(to));
  }
  if (categoryID !== undefined) {
    where.push("(cT.fromCategoryID = ? OR cT.toCategoryID = ?)");
    const id = parseId(categoryID);
    values.push(id, id);
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const joins = `FROM categoryTransfer cT
    JOIN category fC ON fC.categoryID = cT.fromCategoryID
    JOIN category tC ON tC.categoryID = cT.toCategoryID`;
  const [rows, [summary]] = await Promise.all([
    querySql(
      `SELECT cT.catTranID, cT.catTranDate AS date, cT.catTranAmt AS amount,
              fC.categoryName AS fromEnvelope, tC.categoryName AS toEnvelope,
              cT.catTranMemo AS memo, cT.catTranExtra AS extra
       ${joins} ${clause}
       ORDER BY cT.catTranDate DESC, cT.catTranID DESC
       LIMIT ?;`,
      [...values, limit]
    ),
    querySql(
      `SELECT COUNT(*) AS matched, COALESCE(SUM(cT.catTranAmt), 0) AS total
       ${joins} ${clause};`,
      values
    ),
  ]);
  return {
    rows: rows.map((row) => ({ ...row, extra: Boolean(row.extra) })),
    matched: summary.matched,
    total: summary.total,
  };
}

function createCatTransfer(catTransfer, triggeringSessionID, connection) {
  return tableInsert(tableName, catTransfer, triggeringSessionID, connection);
}

function updateCatTransfer(catTransfer, triggeringSessionID) {
  parseId(catTransfer?.catTranID, "Invalid Category Transfer ID provided.");
  return tableUpdate(tableName, catTransfer, "catTranID", triggeringSessionID);
}

function deleteCatTransfer(id, triggeringSessionID) {
  return tableDelete(tableName, "catTranID", id, triggeringSessionID);
}

/**
 * Deletes several transfers in one database transaction: all or nothing (400
 * if one doesn't exist).
 *
 * @param {number[]} ids - Validated IDs (see parseIdList)
 * @param {string} triggeringSessionID
 */
function deleteCatTransfers(ids, triggeringSessionID) {
  return tableDeleteMany(
    tableName,
    "catTranID",
    ids,
    triggeringSessionID,
    "Category Transfer not found."
  );
}

// The transfers "Got Paid" would make (the SELECT in AutoCatTrans.sql).
// `date` is the user's local date (yyyy-MM-dd): the transfers' date and the
// month they budget for.
async function autoCatTransfer(date, connection) {
  const today = parseISODate(date, "Invalid or missing date, use yyyy-MM-dd.");
  const [pay] = await querySql(
    `SELECT c.payDate, f.timeOpLength FROM category c
     LEFT JOIN timeOptions f ON f.timeOpID = c.timeOpID
     WHERE c.categoryID = 1;`,
    [],
    connection
  );
  return querySql(
    autoCatTransferSQL,
    [today, paydaysBefore(pay, today)],
    connection
  );
}

/**
 * Makes the "Got Paid" transfers: one row per transfer, all in one
 * transaction, each through tableInsert so other sessions get an SSE event.
 * Returns the created rows with their catTranIDs.
 */
async function autoCatTransferInsert(date, triggeringSessionID) {
  const created = [];
  await transactionWrapper(async (connection) => {
    const transfers = await autoCatTransfer(date, connection);
    for (const transfer of transfers) {
      const data = { ...transfer };
      const result = await tableInsert(
        tableName,
        data,
        triggeringSessionID,
        connection
      );
      created.push({ ...data, catTranID: result.insertId });
    }
  });
  return created;
}

module.exports = {
  catTransferFromBody,
  deleteCatTransfers,
  getCatTransfers,
  findCatTransfers,
  createCatTransfer,
  updateCatTransfer,
  deleteCatTransfer,
  autoCatTransfer,
  autoCatTransferInsert,
};
