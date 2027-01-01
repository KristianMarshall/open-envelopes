// Loans: how a Net Worth liability is paid down (docs/code/loans.md). Its
// balance is worked out from these and its entries (utils/loan.js), never
// stored.
const ApiError = require("../../utils/ApiError");
const { pickColumns, id, date, amount, text } = require("../../utils/pickColumns");
const {
  querySql,
  tableInsert,
  tableUpdate,
  tableDelete,
  transactionWrapper,
} = require("../db");

const tableName = "loan";

const LOAN_KINDS = ["fixedMortgage", "variableMortgage", "other"];
const PAYMENTS_A_YEAR = [12, 24, 26, 52];

const oneOf = (choices) => (value, name) => {
  if (!choices.includes(value))
    throw new ApiError(400, `${name} must be one of ${choices.join(", ")}.`);
  return value;
};

/** A money amount for DECIMAL(12, 2), above 0 */
const positiveAmount = (value, name) => {
  const number = amount(12)(value, name);
  if (number < 0.01) throw new ApiError(400, `${name} must be above 0.`);
  return number;
};

const rate = (value, name) => {
  const number = amount(12)(value, name);
  if (number < 0 || number > 100)
    throw new ApiError(400, `${name} must be from 0 to 100 percent.`);
  return number;
};

const loanColumns = {
  loanKind: oneOf(LOAN_KINDS),
  loanRate: rate,
  loanPayment: positiveAmount,
  loanFrequency: oneOf(PAYMENTS_A_YEAR),
  loanPayday: date,
};

const loanFromBody = (body, isNew) =>
  pickColumns(body, loanColumns, {
    required: isNew ? Object.keys(loanColumns) : [],
  });

/** The loans of items that aren't deleted, by name */
function getLoans() {
  return querySql(
    `SELECT l.*, nwC.netWorthCatName
     FROM ${tableName} l
       JOIN netWorthCategory nwC ON nwC.netWorthCatID = l.netWorthCatID
     WHERE nwC.netWorthCatDeleted = 0
     ORDER BY nwC.netWorthCatName, l.netWorthCatID;`
  );
}

/** Checks that the item is an active liability that isn't a loan yet */
async function checkItem(netWorthCatID, connection) {
  const [item] = await querySql(
    `SELECT nwC.netWorthCatType, nwC.netWorthCatDeleted,
            l.netWorthCatID AS loanID
     FROM netWorthCategory nwC
       LEFT JOIN ${tableName} l ON l.netWorthCatID = nwC.netWorthCatID
     WHERE nwC.netWorthCatID = ? FOR UPDATE;`,
    [netWorthCatID],
    connection
  );
  if (item?.netWorthCatType !== "liability" || item.netWorthCatDeleted)
    throw new ApiError(400, "Choose an active Net Worth liability.");
  if (item.loanID != null)
    throw new ApiError(400, "This is set up as a loan already.");
}

/**
 * Sets up a loan, all of it or nothing: on the liability `netWorthCatID`, or
 * on a new one called `netWorthCatName`. With `owed` and its `date`, what is
 * owed that day is entered too, as its first check.
 *
 * @returns {Promise<{netWorthCatID: number, netWorthID: number|undefined}>}
 *   The item, and the entry when one was made.
 */
async function createLoan(body, source) {
  const loan = loanFromBody(body, true);
  const { netWorthCatName, ...item } = pickColumns(body, {
    netWorthCatID: id,
    netWorthCatName: text(255, { allowEmpty: false }),
  });
  const check =
    body.owed === undefined
      ? null
      : pickColumns(
          body,
          { owed: positiveAmount, date },
          { required: ["owed", "date"] }
        );
  let { netWorthCatID } = item;
  let netWorthID;
  await transactionWrapper(async (connection) => {
    if (netWorthCatID === undefined) {
      if (netWorthCatName === undefined)
        throw new ApiError(400, "netWorthCatID or netWorthCatName is required.");
      ({ insertId: netWorthCatID } = await tableInsert(
        "netWorthCategory",
        { netWorthCatName: netWorthCatName.trim(), netWorthCatType: "liability" },
        source,
        connection
      ));
    } else await checkItem(netWorthCatID, connection);
    if (check)
      ({ insertId: netWorthID } = await tableInsert(
        "netWorth",
        {
          netWorthDate: check.date,
          netWorthAmt: -check.owed,
          netWorthCatID,
          netWorthMemo: "Checked",
        },
        source,
        connection
      ));
    await tableInsert(tableName, { netWorthCatID, ...loan }, source, connection);
  });
  return { netWorthCatID, netWorthID };
}

/** Changes a loan's terms: `netWorthCatID` and the ones that change */
function updateLoan(body, source) {
  const { netWorthCatID } = pickColumns(
    body,
    { netWorthCatID: id },
    { required: ["netWorthCatID"] }
  );
  return tableUpdate(
    tableName,
    { ...loanFromBody(body, false), netWorthCatID },
    "netWorthCatID",
    source
  );
}

/** Stops working out the balance; the item and its entries stay */
function deleteLoan(netWorthCatID, source) {
  return tableDelete(tableName, "netWorthCatID", netWorthCatID, source);
}

module.exports = { loanFromBody, getLoans, createLoan, updateLoan, deleteLoan };
