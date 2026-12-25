// Investment accounts, securities and activities, and the snapshot the
// Portfolio page shows (GET /api/portfolio): every account's holdings, cash,
// gains and value, and its value history, all from saved prices. The
// arithmetic is in utils/portfolio.js; prices are fetched and saved by
// PortfolioPrices.queries.js.
const { DateTime } = require("luxon");
const ApiError = require("../../utils/ApiError");
const {
  pickColumns,
  id,
  date,
  amount,
  flag,
  text,
  integer,
  nullable,
} = require("../../utils/pickColumns");
const {
  byDateThenID,
  activityFromTransfer,
  portfolioAt,
  marketOn,
  valueHistory,
  holdingHistory: holdingHistoryOf,
  splitHints,
  signedAmount,
  tradeAmount,
  rateFromAmount,
  feeFromAmount,
} = require("../../utils/portfolio");
const { usdRateOn, fetchUsdRates } = require("./PortfolioPrices.queries");
const {
  querySql,
  tableInsert,
  tableUpdate,
  tableDeleteMany,
  transactionWrapper,
} = require("../db");

const ACTIVITY_TYPES = [
  "deposit",
  "withdrawal",
  "buy",
  "sell",
  "dividend",
  "split",
];
// The largest number in a split's ratio (SMALLINT UNSIGNED, migration 025)
const MAX_SPLIT_SHARES = 10000;
const CURRENCIES = ["CAD", "USD"];
const SYMBOL_PATTERN = /^[A-Za-z0-9.^=-]{1,20}$/;
const FILL_TIME_PATTERN =
  /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d{1,3})?)?(Z|[+-]\d\d:\d\d)$/;
// The value history goes back at most this far
const HISTORY_YEARS = 5;

// --- Checks for pickColumns -------------------------------------------------

/** One of `options`. */
const oneOf = (options) => (value, name) => {
  if (!options.includes(value)) throw new ApiError(400, `Invalid ${name}.`);
  return value;
};

/**
 * A number for a DECIMAL column with `whole` digits before the point and
 * `places` after it, rounded to `places`.
 */
const decimal = (whole, places) => (value, name) => {
  const number = amount(whole + 2)(value, name);
  const rounded = Math.round(number * 10 ** places) / 10 ** places;
  if (Math.abs(rounded) >= 10 ** whole)
    throw new ApiError(400, `${name} is too large.`);
  return rounded;
};

/** A fill time with its UTC offset, e.g. 2026-11-04T11:07-05:00. */
const fillTime = (value, name) => {
  const valid =
    typeof value === "string" &&
    FILL_TIME_PATTERN.test(value) &&
    DateTime.fromISO(value, { setZone: true }).isValid;
  if (!valid)
    throw new ApiError(400, `${name} must include a time and UTC offset.`);
  return value;
};

/** A ticker symbol as Yahoo writes it (VFV.TO, AAPL), in capitals. */
const symbol = (value) => {
  if (typeof value !== "string" || !SYMBOL_PATTERN.test(value.trim()))
    throw new ApiError(400, "Enter a valid ticker symbol.");
  return value.trim().toUpperCase();
};

/** A name: text that isn't blank, trimmed. */
const name = (value, field) =>
  text(255, { allowEmpty: false })(value, field).trim();

// What a client may set (see pickColumns); anything else in a body is dropped
const accountColumns = {
  portfolioAccountName: name,
  portfolioAccountHidden: flag,
};

const securityColumns = {
  securitySymbol: symbol,
  securityName: text(255, { allowEmpty: false }),
  securityCurrency: oneOf(CURRENCIES),
  securityType: nullable(text(32)),
};

// The digits match the columns in migration 021, the split's in 025
const activityColumns = {
  portfolioAccountID: id,
  activityDate: date,
  activityType: oneOf(ACTIVITY_TYPES),
  securityID: nullable(id),
  activityQuantity: nullable(decimal(12, 6)),
  activityPrice: nullable(decimal(10, 4)),
  activitySplitNew: nullable(integer(1, MAX_SPLIT_SHARES)),
  activitySplitOld: nullable(integer(1, MAX_SPLIT_SHARES)),
  activityFee: nullable(decimal(8, 2)),
  activityNativeAmount: nullable(decimal(10, 4)),
  activityFillTime: nullable(fillTime),
  activityAmount: nullable(decimal(10, 2)),
  activityBookingDate: nullable(date),
  activityConversionRate: nullable(decimal(6, 6)),
  activityConversionMemo: nullable(text()),
  activityMemo: nullable(text()),
};

// --- Reads ------------------------------------------------------------------

// `activityMarketRate` is a USD trade's USD/CAD close, as usdRateOn finds it
// (on its date or the newest of the week before), for the page to show how
// far the rate used is from it. It isn't stored on the activity.
const ACTIVITY_SQL = `SELECT a.*, s.securitySymbol, s.securityName,
                             s.securityCurrency,
                             IF(s.securityCurrency = 'USD'
                                  AND a.activityType IN ('buy', 'sell'),
                                (SELECT r.rateToCad FROM fxRate r
                                 WHERE r.rateCurrency = 'USD'
                                   AND r.rateDate <= a.activityDate
                                   AND r.rateDate >= a.activityDate - INTERVAL 7 DAY
                                 ORDER BY r.rateDate DESC LIMIT 1),
                                NULL) AS activityMarketRate
                      FROM portfolioActivity a
                      LEFT JOIN security s ON s.securityID = a.securityID`;

/** The accounts that aren't deleted, by name. */
function readAccounts(connection) {
  return querySql(
    `SELECT * FROM portfolioAccount
     WHERE NOT portfolioAccountDeleted
     ORDER BY portfolioAccountName, portfolioAccountID;`,
    [],
    connection
  );
}

/** The saved securities, by symbol. */
function readSecurities() {
  return querySql("SELECT * FROM security ORDER BY securitySymbol;");
}

/** One security, or undefined for an ID that doesn't exist. */
async function readSecurity(securityID) {
  const [security] = await querySql(
    "SELECT * FROM security WHERE securityID = ?;",
    [securityID]
  );
  return security;
}

/** The splits Yahoo listed up to `date`, with their security's symbol. */
function readSplits(date) {
  return querySql(
    `SELECT p.securityID, s.securitySymbol, p.splitDate, p.splitNew, p.splitOld
     FROM securitySplit p
     JOIN security s ON s.securityID = p.securityID
     WHERE p.splitDate <= ?
     ORDER BY p.splitDate, s.securitySymbol;`,
    [date]
  );
}

/**
 * The non-zero transactions of funding envelopes, as activities: one
 * account's, or every account's when `accountID` is null.
 */
async function readTransfers(accountID, connection) {
  const where = accountID == null ? "" : "AND p.portfolioAccountID = ?";
  const rows = await querySql(
    `SELECT t.transactionID, t.transactionDate, t.transactionAmt,
            t.transactionMemo, p.portfolioAccountID
     FROM transaction t
     JOIN portfolioAccount p ON p.fundingCategoryID = t.categoryID
     WHERE t.transactionAmt <> 0 ${where}
     ORDER BY t.transactionDate, t.transactionID;`,
    accountID == null ? [] : [accountID],
    connection
  );
  return rows.map((row) => activityFromTransfer(row, row.portfolioAccountID));
}

/**
 * Activities with their security's symbol, name and currency, and the
 * transactions of funding envelopes as deposits and withdrawals (activityID
 * null, see activityFromTransfer), in date order: one account's, or every
 * account's when `accountID` is null. On one day the transactions come first.
 */
async function readActivities(accountID, connection) {
  const where = accountID == null ? "" : "WHERE a.portfolioAccountID = ?";
  const activities = await querySql(
    `${ACTIVITY_SQL} ${where} ORDER BY a.activityDate, a.activityID;`,
    accountID == null ? [] : [accountID],
    connection
  );
  const transfers = await readTransfers(accountID, connection);
  return [...transfers, ...activities].toSorted(byDateThenID);
}

/** One activity with its security's fields, or undefined. */
async function readActivity(activityID, connection) {
  const [activity] = await querySql(
    `${ACTIVITY_SQL} WHERE a.activityID = ?;`,
    [activityID],
    connection
  );
  return activity;
}

/**
 * Saved prices and USD rates up to `date`, each sorted by date (the market
 * argument of utils/portfolio.js).
 */
async function loadMarketData(date, connection) {
  const [prices, rates] = await Promise.all([
    querySql(
      `SELECT securityID, priceDate, priceClose FROM securityPrice
       WHERE priceDate <= ? ORDER BY priceDate;`,
      [date],
      connection
    ),
    querySql(
      `SELECT rateDate, rateToCad FROM fxRate
       WHERE rateCurrency = 'USD' AND rateDate <= ? ORDER BY rateDate;`,
      [date],
      connection
    ),
  ]);
  return { prices, rates };
}

// --- Accounts and securities ------------------------------------------------

/**
 * Creates an account (it needs a name) or renames or hides one (it needs the
 * portfolioAccountID of an account that isn't deleted). A new account with
 * the portfolioAccountID of a deleted one brings that one back (undoing a
 * delete), under the name sent, else its old name.
 */
async function saveAccount(body, source, isNew, today) {
  const account = pickColumns(body, accountColumns, {
    required: isNew ? ["portfolioAccountName"] : [],
  });
  if (isNew) {
    const deleted = await deletedAccount(body);
    // A restore never deposits: the first save's deposit is still there
    if (!deleted) return insertAccount(account, body.startingBalance, today, source);
    const result = await tableUpdate(
      "portfolioAccount",
      {
        ...account,
        portfolioAccountName:
          account.portfolioAccountName ??
          deleted.portfolioAccountName.replace(DELETED_SUFFIX, ""),
        portfolioAccountDeleted: false,
        portfolioAccountID: deleted.portfolioAccountID,
      },
      "portfolioAccountID",
      source
    );
    return { ...result, insertId: deleted.portfolioAccountID };
  }

  const accountID = id(body.portfolioAccountID, "Portfolio account");
  const [existing] = await querySql(
    `SELECT portfolioAccountID FROM portfolioAccount
     WHERE portfolioAccountID = ? AND NOT portfolioAccountDeleted;`,
    [accountID]
  );
  if (!existing) throw new ApiError(404, "Investment account not found.");
  return tableUpdate(
    "portfolioAccount",
    { ...account, portfolioAccountID: accountID },
    "portfolioAccountID",
    source
  );
}

/**
 * Adds an account and, for a starting balance above zero, a deposit of it
 * dated `today`, in one transaction (a refused deposit leaves no account).
 * Blank, null or 0 means no deposit.
 */
async function insertAccount(account, startingBalance, today, source) {
  const balance = startingBalance ? decimal(10, 2)(startingBalance, "Starting balance") : 0;
  if (balance < 0)
    throw new ApiError(400, "Enter a starting balance of zero or more.");
  if (!balance) return tableInsert("portfolioAccount", account, source);

  let result;
  await transactionWrapper(async (connection) => {
    result = await tableInsert("portfolioAccount", account, source, connection);
    const deposit = {
      portfolioAccountID: result.insertId,
      activityDate: today,
      activityType: "deposit",
      activityAmount: balance,
      activityMemo: "Starting balance",
    };
    await prepareActivity(deposit, deposit, undefined, connection);
    await tableInsert("portfolioActivity", deposit, source, connection);
  });
  return result;
}

// What a deleted account's name ends with: " (deleted)", " (deleted 2)", ...
const DELETED_SUFFIX = / \(deleted( \d+)?\)$/;

/** The deleted account a new one's ID stands for, if any. */
async function deletedAccount(body) {
  if (body.portfolioAccountID === undefined) return undefined;
  const accountID = id(body.portfolioAccountID, "Portfolio account");
  const [found] = await querySql(
    "SELECT * FROM portfolioAccount WHERE portfolioAccountID = ?;",
    [accountID]
  );
  if (found && !found.portfolioAccountDeleted)
    throw new ApiError(400, "That investment account already exists.");
  return found;
}

// The name a deleted account gets, so its old one can be used again (as
// budget accounts do, `endedAccountName` in Account.queries.js)
async function deletedAccountName(accountName) {
  const base = accountName.slice(0, 200);
  for (let n = 1; ; n++) {
    const candidate = `${base} (deleted${n > 1 ? ` ${n}` : ""})`;
    const [other] = await querySql(
      "SELECT 1 FROM portfolioAccount WHERE portfolioAccountName = ?;",
      [candidate]
    );
    if (!other) return candidate;
  }
}

/**
 * Deletes an account, which only marks it (its activities stay for the
 * ledger) and renames it "<name> (deleted)", so a new account can have its
 * name. An account linked to a Net Worth item or funded by an envelope must
 * be unlinked first.
 */
async function deleteAccount(body, source) {
  const accountID = id(body?.portfolioAccountID, "Portfolio account");
  const [existing] = await querySql(
    `SELECT netWorthCatID, fundingCategoryID, portfolioAccountName
     FROM portfolioAccount
     WHERE portfolioAccountID = ? AND NOT portfolioAccountDeleted;`,
    [accountID]
  );
  if (!existing) throw new ApiError(404, "Investment account not found.");
  if (existing.netWorthCatID != null)
    throw new ApiError(
      400,
      "This investment account is linked to a Net Worth item. Unlink it first."
    );
  if (existing.fundingCategoryID != null)
    throw new ApiError(
      400,
      "This investment account has a funding envelope. Unlink it first."
    );
  return tableUpdate(
    "portfolioAccount",
    {
      portfolioAccountID: accountID,
      portfolioAccountName: await deletedAccountName(
        existing.portfolioAccountName
      ),
      portfolioAccountDeleted: true,
    },
    "portfolioAccountID",
    source
  );
}

/**
 * Adds a security (from the symbol picker or typed in), or returns the saved
 * one with that symbol.
 *
 * @throws {ApiError} 400 when the symbol is saved with another currency.
 */
async function saveSecurity(body, source) {
  const security = pickColumns(body, securityColumns, {
    required: ["securitySymbol", "securityName", "securityCurrency"],
  });
  const [existing] = await querySql(
    "SELECT * FROM security WHERE securitySymbol = ?;",
    [security.securitySymbol]
  );
  if (existing) {
    if (existing.securityCurrency !== security.securityCurrency)
      throw new ApiError(400, "That symbol is listed with another currency.");
    return existing;
  }
  const result = await tableInsert("security", security, source);
  return { ...security, securityID: result.insertId };
}

// --- Activities -------------------------------------------------------------

const isTrade = (type) => type === "buy" || type === "sell";
const isSplit = (type) => type === "split";
const usesSecurity = (type) =>
  isTrade(type) || type === "dividend" || isSplit(type);

// What only a buy or sell has
const TRADE_FIELDS = [
  "activityQuantity",
  "activityPrice",
  "activityFee",
  "activityNativeAmount",
  "activityFillTime",
  "activityConversionRate",
];
// What only a split has: its ratio, new shares for old
const SPLIT_FIELDS = ["activitySplitNew", "activitySplitOld"];

/** Checks the fill time and booking date against the activity date. */
function checkDates(activity) {
  const { activityDate, activityFillTime, activityBookingDate } = activity;
  if (activityFillTime && !activityFillTime.startsWith(`${activityDate}T`))
    throw new ApiError(400, "Fill time must be on the activity date.");
  if (activityBookingDate && activityBookingDate < activityDate)
    throw new ApiError(400, "Settlement date cannot precede the activity date.");
}

/**
 * Sets to null the fields the activity's type doesn't use. A split has only
 * its security, ratio and memo: no cash, so no amount or settlement date.
 */
function clearUnusedFields(activity) {
  const type = activity.activityType;
  if (!isTrade(type)) for (const field of TRADE_FIELDS) activity[field] = null;
  if (!isSplit(type)) for (const field of SPLIT_FIELDS) activity[field] = null;
  if (!usesSecurity(type)) activity.securityID = null;
  if (!usesSecurity(type) || isSplit(type)) activity.activityConversionMemo = null;
  if (isSplit(type)) {
    activity.activityAmount = null;
    activity.activityBookingDate = null;
  }
}

/** Checks a split's ratio: both numbers, and not the same. */
function checkSplitRatio(activity) {
  if (!isSplit(activity.activityType)) return;
  const { activitySplitNew: newShares, activitySplitOld: oldShares } = activity;
  if (newShares == null || oldShares == null || newShares === oldShares)
    throw new ApiError(
      400,
      "Enter the split's ratio, new shares for old, such as 2 for 1."
    );
}

/** Checks shares, price, fee, fill amount and rate. */
function checkTradeNumbers(activity) {
  const {
    activityType,
    activityQuantity,
    activityPrice,
    activityFee,
    activityNativeAmount,
    activityConversionRate,
  } = activity;
  if (isTrade(activityType) && !(activityQuantity > 0 && activityPrice > 0))
    throw new ApiError(400, "Enter positive shares and a positive price.");
  if (
    activityFee < 0 ||
    (activityNativeAmount != null && activityNativeAmount <= 0) ||
    (activityConversionRate != null && activityConversionRate <= 0)
  )
    throw new ApiError(
      400,
      "Enter positive amounts and rates and a nonnegative fee."
    );
}

/** The currency of the activity's security, or null for cash activities. */
async function securityCurrency(activity, connection) {
  if (!usesSecurity(activity.activityType)) return null;
  const [security] = await querySql(
    "SELECT securityCurrency FROM security WHERE securityID = ?;",
    [activity.securityID ?? null],
    connection
  );
  if (!security) throw new ApiError(400, "Choose a security.");
  return security.securityCurrency;
}

// What a trade's CAD amount is worked out from
const AMOUNT_INPUTS = [
  "activityType",
  "securityID",
  "activityQuantity",
  "activityPrice",
  "activityFee",
  "activityNativeAmount",
  "activityConversionRate",
];

const SALE_FEE_TOO_LARGE = "A sale's fee can't be more than its proceeds.";

/**
 * Whether a trade's CAD amount comes from the request: a number sent for it
 * decides the rate (USD) or the fee (CAD), even when the request also set
 * those. Otherwise the amount is worked out from them.
 */
const amountTyped = (fields) => fields.activityAmount != null;

/**
 * Whether a USD trade's rate is looked up: no amount was typed, and it has
 * no rate or its date changed without a rate sent with it. `fields` are what
 * the request set.
 */
const needsRate = (activity, fields) =>
  !amountTyped(fields) &&
  (activity.activityConversionRate == null ||
    ("activityDate" in fields && !("activityConversionRate" in fields)));

/**
 * A trade's rate (`activityConversionRate`, CAD per USD): none for a CAD
 * security, whose rate is 1; for a USD one the rate sent or stored, else the
 * saved USD/CAD close on its date (saveActivity has fetched it if none was
 * saved). It is kept on the row, so it doesn't move later. A typed amount
 * works the rate out instead (setAmount).
 */
async function setTradeRate(activity, fields, currency, connection) {
  if (currency !== "USD") {
    activity.activityConversionRate = null;
    return;
  }
  if (!needsRate(activity, fields)) return;
  const rate = await usdRateOn(activity.activityDate, connection);
  if (rate == null)
    throw new ApiError(
      400,
      `No USD/CAD rate could be found for ${activity.activityDate}. Try again later, or type the rate.`
    );
  activity.activityConversionRate = rate;
}

/** An amount with its type's sign, checked: cents, and not zero. */
function signedChecked(type, amount) {
  if (amount == null) throw new ApiError(400, "Enter the amount.");
  const signed = decimal(10, 2)(signedAmount(type, amount), "activityAmount");
  if (signed === 0) throw new ApiError(400, "Enter an amount other than zero.");
  return signed;
}

/**
 * A typed amount works out a USD trade's rate or a CAD trade's fee, unless
 * the rate or fee it has already gives that amount (an undo sends the whole
 * row back). The typed amount is what is stored, even when the rounded rate
 * would give a cent more or less.
 */
function workOutRateOrFee(activity, currency) {
  const { activityType: type, activityAmount: amount } = activity;
  const rate = currency === "USD" ? activity.activityConversionRate : 1;
  if (rate != null && tradeAmount(activity, rate) === amount) return;

  if (currency === "USD") {
    const worked = rateFromAmount(activity, amount);
    if (worked == null) throw new ApiError(400, SALE_FEE_TOO_LARGE);
    activity.activityConversionRate = worked;
    return;
  }
  const fee = feeFromAmount(activity, amount);
  if (fee < 0)
    throw new ApiError(
      400,
      type === "buy"
        ? "The amount is less than shares x price; check the price."
        : "The amount is more than shares x price; check the price."
    );
  activity.activityFee = fee;
}

/**
 * Whether a trade's amount is worked out again: it is new or has none, the
 * request cleared it, or something it is worked out from changed (the rate
 * looked up again included). Otherwise the stored amount stays, so editing
 * the memo doesn't move it by a cent.
 */
const amountReworked = (activity, fields, stored) =>
  !stored ||
  stored.activityAmount == null ||
  ("activityAmount" in fields && fields.activityAmount == null) ||
  AMOUNT_INPUTS.some((field) => activity[field] !== stored[field]);

/**
 * Sets the CAD amount, with the sign its type gives it. Deposits,
 * withdrawals and dividends need one typed; a split has none. On a trade,
 * whichever was changed decides the other: a typed amount works out the rate
 * (USD) or the fee (CAD); otherwise the amount is worked out from the fill,
 * fee and rate. `stored` is the row before this request (none for a new one).
 */
function setAmount(activity, fields, stored, currency) {
  const type = activity.activityType;
  if (isSplit(type)) return;
  if (!isTrade(type)) {
    activity.activityAmount = signedChecked(type, activity.activityAmount);
    return;
  }
  if (amountTyped(fields)) {
    activity.activityAmount = signedChecked(type, fields.activityAmount);
    workOutRateOrFee(activity, currency);
    return;
  }
  if (amountReworked(activity, fields, stored)) {
    activity.activityAmount = tradeAmount(
      activity,
      activity.activityConversionRate ?? 1
    );
    if (type === "sell" && activity.activityAmount <= 0)
      throw new ApiError(400, SALE_FEE_TOO_LARGE);
  }
  activity.activityAmount = signedChecked(type, activity.activityAmount);
}

/**
 * Checks a whole activity row, clears what its type doesn't use, and sets a
 * trade's rate, fee and CAD amount. `fields` are what the request set (a
 * PATCH names only what changed), `stored` the row before it.
 */
async function prepareActivity(activity, fields, stored, connection) {
  checkDates(activity);
  clearUnusedFields(activity);
  const currency = await securityCurrency(activity, connection);
  checkTradeNumbers(activity);
  checkSplitRatio(activity);
  if (isTrade(activity.activityType))
    await setTradeRate(activity, fields, currency, connection);
  setAmount(activity, fields, stored, currency);
}

/** The stored row's columns, which a PATCH's fields are laid over. */
const storedColumns = (activity) =>
  Object.fromEntries(
    Object.keys(activityColumns).map((column) => [column, activity[column]])
  );

/**
 * Fetches the USD/CAD closes that the USD trades among `rows` need, if none
 * are saved, before the save's transaction starts: a slow price source
 * shouldn't hold the accounts' locks. A row is `{ activity, fields }`, the
 * whole row and what the request set.
 */
async function fetchRatesFor(rows, source) {
  const dates = [];
  for (const { activity, fields } of rows) {
    if (!isTrade(activity.activityType) || !needsRate(activity, fields)) continue;
    if ((await securityCurrency(activity)) === "USD")
      dates.push(activity.activityDate);
  }
  if (dates.length) await fetchUsdRates(dates, source);
}

/**
 * Locks every account that isn't deleted, so two writes can't check the same
 * account's ledger at once, and returns their IDs.
 */
async function lockAccounts(connection) {
  const accounts = await querySql(
    `SELECT portfolioAccountID FROM portfolioAccount
     WHERE NOT portfolioAccountDeleted
     ORDER BY portfolioAccountID FOR UPDATE;`,
    [],
    connection
  );
  return accounts.map((account) => account.portfolioAccountID);
}

/**
 * Replays an account's ledger, which throws when a sale is for more shares
 * than were held on its date, or a split is of a security not held then.
 */
function checkSharesCovered(activities) {
  portfolioAt(activities, "9999-12-31");
}

const NEW_ACTIVITY_REQUIRED = [
  "portfolioAccountID",
  "activityDate",
  "activityType",
];

// The order a batch is inserted in, which is the order of a day's rows
// without a fill time: by date, a day's buys before its sales
const buysFirst = (a, b) =>
  a.fields.activityDate.localeCompare(b.fields.activityDate) ||
  Number(a.fields.activityType === "sell") -
    Number(b.fields.activityType === "sell");

/** Checks a new row of a batch and inserts it; returns its ID. */
async function insertActivity({ fields, activityID }, accountIDs, source, connection) {
  if (activityID != null && (await readActivity(activityID, connection)))
    throw new ApiError(400, "Activity ID already in use.");
  const activity = { ...fields };
  if (!accountIDs.includes(activity.portfolioAccountID))
    throw new ApiError(400, "Choose an investment account.");
  await prepareActivity(activity, fields, undefined, connection);
  const result = await tableInsert(
    "portfolioActivity",
    activityID == null ? activity : { ...activity, activityID },
    source,
    connection
  );
  return activityID ?? result.insertId;
}

/**
 * Creates activities in one transaction, all or nothing. A row may carry the
 * `activityID` of a deleted one (an undo bringing it back). The ledgers are
 * replayed once, after every row is in, so a sale listed before its buy is
 * fine, on the same day too: a day's buys go in first unless fill times say
 * otherwise.
 *
 * @param {Object[]} bodies - Rows as a POST takes them.
 * @returns {Promise<number[]>} The IDs, in the order the rows were sent.
 */
async function createActivities(bodies, source) {
  const rows = bodies.map((body, index) => ({
    index,
    fields: pickColumns(body, activityColumns, {
      required: NEW_ACTIVITY_REQUIRED,
    }),
    activityID: body.activityID == null ? null : id(body.activityID, "Activity"),
  }));
  await fetchRatesFor(
    rows.map(({ fields }) => ({ activity: fields, fields })),
    source
  );

  const activityIDs = [];
  await transactionWrapper(async (connection) => {
    const accountIDs = await lockAccounts(connection);
    for (const row of rows.toSorted(buysFirst))
      activityIDs[row.index] = await insertActivity(
        row,
        accountIDs,
        source,
        connection
      );
    const touched = new Set(rows.map((row) => row.fields.portfolioAccountID));
    for (const accountID of touched)
      checkSharesCovered(await readActivities(accountID, connection));
  });
  return activityIDs;
}

/**
 * Creates an activity (POST; with an `activityID` that isn't in use, an undo
 * restoring a deleted one) or changes one (PATCH, a partial row: the fields
 * it names, where null clears a field). The whole row is checked and the
 * account's ledger replayed before it is saved.
 *
 * @returns {Promise<Object>} The saved activity, as readActivities gives it.
 */
async function saveActivity(body, source, isNew) {
  if (isNew) {
    const [activityID] = await createActivities([body], source);
    return readActivity(activityID);
  }

  const fields = pickColumns(body, activityColumns);
  const activityID = id(body.activityID, "Activity");
  const found = await readActivity(activityID);
  await fetchRatesFor(
    [{ activity: { ...(found && storedColumns(found)), ...fields }, fields }],
    source
  );

  await transactionWrapper(async (connection) => {
    const accountIDs = await lockAccounts(connection);
    const existing = await readActivity(activityID, connection);
    if (!existing) throw new ApiError(404, "Activity not found.");

    const stored = storedColumns(existing);
    const activity = { ...stored, ...fields };
    if (!accountIDs.includes(activity.portfolioAccountID))
      throw new ApiError(400, "Choose an investment account.");
    await prepareActivity(activity, fields, stored, connection);
    await tableUpdate(
      "portfolioActivity",
      { ...activity, activityID },
      "activityID",
      source,
      connection
    );

    // The account it is in now, and the one it was moved from
    const touched = new Set([
      activity.portfolioAccountID,
      existing.portfolioAccountID,
    ]);
    for (const accountID of touched)
      checkSharesCovered(await readActivities(accountID, connection));
  });
  return readActivity(activityID);
}

/**
 * Deletes activities, all or none. The ledgers are replayed without them
 * first, so a buy that a later sale or split needs can't be deleted.
 *
 * @param {number[]} activityIDs - Validated IDs.
 */
async function deleteActivities(activityIDs, source) {
  const deleted = new Set(activityIDs);
  const rows = await querySql(
    "SELECT portfolioAccountID FROM portfolioActivity WHERE activityID IN (?);",
    [activityIDs]
  );
  for (const accountID of new Set(rows.map((row) => row.portfolioAccountID))) {
    const activities = await readActivities(accountID);
    checkSharesCovered(
      activities.filter((activity) => !deleted.has(activity.activityID))
    );
  }
  return tableDeleteMany(
    "portfolioActivity",
    "activityID",
    activityIDs,
    source,
    "An activity no longer exists."
  );
}

// --- The snapshot -----------------------------------------------------------

/** Deposits less withdrawals on `date`, in dollars (not a gain or loss). */
function contributionsOn(activities, date) {
  let cents = 0;
  for (const activity of activities) {
    const isContribution =
      activity.activityType === "deposit" ||
      activity.activityType === "withdrawal";
    if (isContribution && activity.activityDate === date)
      cents += Math.round(activity.activityAmount * 100);
  }
  return cents / 100;
}

/**
 * A holding's row for the page: the account's position plus its gains,
 * realized gain and dividends (all time, from the security's `totals`).
 */
function holdingRow(holding, account, security, priorHolding, totals) {
  const { cost, value } = holding;
  const known = cost != null && value != null;
  return {
    ...holding,
    portfolioAccountID: account.portfolioAccountID,
    symbol: security.securitySymbol,
    name: security.securityName,
    realized: totals?.realized ?? 0,
    dividends: totals?.dividends ?? 0,
    gain: known ? value - cost : null,
    gainPct: known && cost !== 0 ? (value - cost) / cost : null,
    today:
      priorHolding?.value != null && value != null
        ? value - priorHolding.value
        : null,
  };
}

/** The account's unrealized plus realized gain, or null when any is unknown. */
function totalGain(current) {
  if (current.value == null) return null;
  const gains = current.holdings.map((holding) =>
    holding.cost == null ? null : holding.value - holding.cost
  );
  if (gains.includes(null)) return null;
  const realized = Object.values(current.realized);
  return [...gains, ...realized].reduce((total, gain) => total + gain, 0);
}

/**
 * One account on `date` and the day before: its totals for the summary, its
 * holdings' rows, and the securities it no longer holds (sold, or only paid
 * a dividend) with their realized gain and dividends.
 */
function accountSummary(account, activities, date, market, securities) {
  const previous = DateTime.fromISO(date).minus({ days: 1 }).toISODate();
  const now = marketOn(market, date);
  const before = marketOn(market, previous);
  const current = portfolioAt(activities, date, now.prices, now.usdToCad);
  const prior = portfolioAt(activities, previous, before.prices, before.usdToCad);

  const totalsOf = new Map(
    current.securities.map((totals) => [totals.securityID, totals])
  );
  const holdings = current.holdings.map((holding) =>
    holdingRow(
      holding,
      account,
      securities.get(holding.securityID),
      prior.holdings.find((old) => old.securityID === holding.securityID),
      totalsOf.get(holding.securityID)
    )
  );
  const held = new Set(holdings.map((holding) => holding.securityID));
  const sold = current.securities
    .filter((totals) => !held.has(totals.securityID))
    .map((totals) => {
      const security = securities.get(totals.securityID);
      return {
        ...totals,
        portfolioAccountID: account.portfolioAccountID,
        symbol: security.securitySymbol,
        name: security.securityName,
        currency: security.securityCurrency,
      };
    });
  const today =
    current.value == null || prior.value == null
      ? null
      : current.value - prior.value - contributionsOn(activities, date);

  const totals = {
    ...account,
    cash: current.cash,
    pendingCash: current.pendingCash,
    value: current.value,
    today,
    totalGain: totalGain(current),
    realizedThisYear: current.realized[date.slice(0, 4)] ?? 0,
    dividendsThisYear: current.dividends[date.slice(0, 4)] ?? 0,
  };
  return { totals, holdings, sold };
}

/**
 * Every day from the first of `activities` (in date order; at most five
 * years back) to `date`, as yyyy-MM-dd.
 */
function historyDays(activities, date) {
  const first = activities[0]?.activityDate;
  if (!first || first > date) return [];

  const end = DateTime.fromISO(date);
  const start = DateTime.max(
    DateTime.fromISO(first),
    end.minus({ years: HISTORY_YEARS })
  );
  const days = [];
  for (let day = start; day <= end; day = day.plus({ days: 1 }))
    days.push(day.toISODate());
  return days;
}

/**
 * Daily values per account from the first activity (at most five years back)
 * to `date`: `{ date, account<ID>: value or null }`.
 */
function historyRows(accounts, activities, date, market) {
  const days = historyDays(activities, date);
  const accountIDs = accounts.map((account) => account.portfolioAccountID);
  return valueHistory(activities, accountIDs, days, market).map((point) => ({
    date: point.date,
    ...Object.fromEntries(
      accountIDs.map((accountID) => [
        `account${accountID}`,
        point.values.get(accountID),
      ])
    ),
  }));
}

/**
 * Everything the Portfolio page shows on `date`, from saved prices only:
 * `{ date, accounts, securities, activities, holdings, soldHoldings,
 * history, pricesAt, splitHints }`. `soldHoldings` are the securities an
 * account no longer holds, with their realized gain, dividends and the last
 * sale's date (`soldOn`). `pricesAt` is the newest saved price's date; `splitHints`
 * are the splits Yahoo listed up to `date` that an account held shares for
 * and has no Split activity for (see splitHints in utils/portfolio.js).
 */
async function snapshot(date) {
  const [accounts, allActivities, market, securities, splits] = await Promise.all(
    [
      readAccounts(),
      readActivities(null),
      loadMarketData(date),
      readSecurities(),
      readSplits(date),
    ]
  );
  // A deleted account keeps its activities, but they aren't shown
  const accountIDs = new Set(accounts.map((row) => row.portfolioAccountID));
  const activities = allActivities.filter((row) =>
    accountIDs.has(row.portfolioAccountID)
  );
  const byAccount = Map.groupBy(activities, (row) => row.portfolioAccountID);
  const bySecurity = new Map(securities.map((row) => [row.securityID, row]));
  const accountActivities = new Map(
    accounts.map((account) => [
      account.portfolioAccountID,
      byAccount.get(account.portfolioAccountID) ?? [],
    ])
  );

  const summaries = accounts.map((account) =>
    accountSummary(
      account,
      byAccount.get(account.portfolioAccountID) ?? [],
      date,
      market,
      bySecurity
    )
  );
  return {
    date,
    accounts: summaries.map((summary) => summary.totals),
    securities,
    activities,
    holdings: summaries.flatMap((summary) => summary.holdings),
    soldHoldings: summaries.flatMap((summary) => summary.sold),
    history: historyRows(accounts, activities, date, market),
    pricesAt: market.prices.at(-1)?.priceDate ?? null,
    splitHints: splitHints(splits, accountActivities),
  };
}

/**
 * Each security's daily value and CAD cost (what was invested in it), added
 * up over the accounts that aren't deleted, or one account's, from the
 * first of their activities (at most five years back) to `date`, and their
 * cash: `[{ date, cash, value<securityID>, cost<securityID> }]`. A security
 * not held on a day has no keys that day; a null is incomplete (see
 * holdingHistory in utils/portfolio.js).
 *
 * @throws {ApiError} 404 for an account that doesn't exist or is deleted.
 */
async function holdingHistory(date, accountID) {
  const accounts = await readAccounts();
  if (
    accountID != null &&
    !accounts.some((account) => account.portfolioAccountID === accountID)
  )
    throw new ApiError(404, "Investment account not found.");
  const accountIDs =
    accountID == null
      ? accounts.map((account) => account.portfolioAccountID)
      : [accountID];
  const [activities, market] = await Promise.all([
    readActivities(accountID),
    loadMarketData(date),
  ]);
  const shown = activities.filter((activity) =>
    accountIDs.includes(activity.portfolioAccountID)
  );
  const days = historyDays(shown, date);
  return holdingHistoryOf(shown, accountIDs, days, market).map((point) => {
    const row = { date: point.date, cash: point.cash };
    for (const [securityID, holding] of point.holdings) {
      row[`value${securityID}`] = holding.value;
      row[`cost${securityID}`] = holding.cost;
    }
    return row;
  });
}

/**
 * The accounts that aren't hidden with their value on `date`, for the
 * Accounts panel.
 */
async function balances(date) {
  const accounts = (await readAccounts()).filter(
    (account) => !account.portfolioAccountHidden
  );
  if (!accounts.length) return [];

  const [activities, market] = await Promise.all([
    readActivities(null),
    loadMarketData(date),
  ]);
  const byAccount = Map.groupBy(activities, (row) => row.portfolioAccountID);
  const { prices, usdToCad } = marketOn(market, date);
  return accounts.map((account) => {
    const current = portfolioAt(
      byAccount.get(account.portfolioAccountID) ?? [],
      date,
      prices,
      usdToCad
    );
    return { ...account, value: current.value, pendingCash: current.pendingCash };
  });
}

module.exports = {
  readAccounts,
  readSecurities,
  readSecurity,
  readActivities,
  loadMarketData,
  saveAccount,
  deleteAccount,
  saveSecurity,
  saveActivity,
  createActivities,
  deleteActivities,
  snapshot,
  holdingHistory,
  balances,
};
