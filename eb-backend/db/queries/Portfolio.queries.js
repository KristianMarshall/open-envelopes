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
  nullable,
} = require("../../utils/pickColumns");
const {
  portfolioAt,
  marketOn,
  valueHistory,
} = require("../../utils/portfolio");
const {
  querySql,
  tableInsert,
  tableUpdate,
  tableDeleteMany,
  transactionWrapper,
} = require("../db");

const ACTIVITY_TYPES = ["deposit", "withdrawal", "buy", "sell", "dividend"];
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

// The digits match the columns in migration 021
const activityColumns = {
  portfolioAccountID: id,
  activityDate: date,
  activityType: oneOf(ACTIVITY_TYPES),
  securityID: nullable(id),
  activityQuantity: nullable(decimal(12, 6)),
  activityPrice: nullable(decimal(10, 4)),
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

const ACTIVITY_SQL = `SELECT a.*, s.securitySymbol, s.securityName,
                             s.securityCurrency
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

/**
 * Activities with their security's symbol, name and currency, in date order:
 * one account's, or every account's when `accountID` is null.
 */
function readActivities(accountID, connection) {
  const where = accountID == null ? "" : "WHERE a.portfolioAccountID = ?";
  return querySql(
    `${ACTIVITY_SQL} ${where} ORDER BY a.activityDate, a.activityID;`,
    accountID == null ? [] : [accountID],
    connection
  );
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
 * the portfolioAccountID of a deleted one, or the name of one, brings that
 * one back (undoing a delete; the name is unique, deleted accounts included).
 */
async function saveAccount(body, source, isNew) {
  const account = pickColumns(body, accountColumns, {
    required: isNew ? ["portfolioAccountName"] : [],
  });
  if (isNew) {
    const deleted = await deletedAccount(body, account.portfolioAccountName);
    if (!deleted) return tableInsert("portfolioAccount", account, source);
    const result = await tableUpdate(
      "portfolioAccount",
      {
        ...account,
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

/** The deleted account a new one's ID or name stands for, if any. */
async function deletedAccount(body, accountName) {
  if (body.portfolioAccountID !== undefined) {
    const accountID = id(body.portfolioAccountID, "Portfolio account");
    const [found] = await querySql(
      "SELECT * FROM portfolioAccount WHERE portfolioAccountID = ?;",
      [accountID]
    );
    if (found && !found.portfolioAccountDeleted)
      throw new ApiError(400, "That investment account already exists.");
    return found;
  }
  const [found] = await querySql(
    `SELECT * FROM portfolioAccount
     WHERE portfolioAccountName = ? AND portfolioAccountDeleted;`,
    [accountName]
  );
  return found;
}

/**
 * Deletes an account, which only marks it (its activities stay for the
 * ledger). An account linked to a Net Worth item must be unlinked first.
 */
async function deleteAccount(body, source) {
  const accountID = id(body?.portfolioAccountID, "Portfolio account");
  const [existing] = await querySql(
    `SELECT netWorthCatID FROM portfolioAccount
     WHERE portfolioAccountID = ? AND NOT portfolioAccountDeleted;`,
    [accountID]
  );
  if (!existing) throw new ApiError(404, "Investment account not found.");
  if (existing.netWorthCatID != null)
    throw new ApiError(
      400,
      "This investment account is linked to a Net Worth item. Unlink it first."
    );
  return tableUpdate(
    "portfolioAccount",
    { portfolioAccountID: accountID, portfolioAccountDeleted: true },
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
const usesSecurity = (type) => isTrade(type) || type === "dividend";
const isDebit = (type) => type === "buy" || type === "withdrawal";

/** Checks the fill time and booking date against the activity date. */
function checkDates(activity) {
  const { activityDate, activityFillTime, activityBookingDate } = activity;
  if (activityFillTime && !activityFillTime.startsWith(`${activityDate}T`))
    throw new ApiError(400, "Fill time must be on the activity date.");
  if (activityBookingDate && activityBookingDate < activityDate)
    throw new ApiError(400, "CAD booking date cannot precede the activity date.");
}

/** Sets to null the fields the activity's type doesn't use. */
function clearUnusedFields(activity) {
  const type = activity.activityType;
  if (!isTrade(type)) {
    activity.activityQuantity = null;
    activity.activityPrice = null;
  }
  if (!usesSecurity(type)) {
    activity.securityID = null;
    activity.activityNativeAmount = null;
    activity.activityFee = null;
    activity.activityConversionRate = null;
    activity.activityConversionMemo = null;
  }
}

/** Checks shares, price, fee, fill amount and conversion rate. */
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

/**
 * The CAD amount of a CAD security's trade or dividend entered without one:
 * the broker's fill amount (or shares times price), signed, less the fee.
 * Null when there is nothing to work it out from. A USD amount is never
 * converted here: only the CAD amount the broker booked counts as cash.
 */
function cadAmountFromFill(activity) {
  const gross =
    activity.activityNativeAmount ??
    (isTrade(activity.activityType)
      ? activity.activityQuantity * activity.activityPrice
      : null);
  if (gross == null) return null;
  const signed = isDebit(activity.activityType) ? -gross : gross;
  return decimal(10, 2)(signed - (activity.activityFee ?? 0), "CAD amount");
}

/**
 * Checks the CAD amount: buys and withdrawals are debits (negative), the
 * others credits. Only a USD security's activity may leave it empty (not
 * converted yet), and then it can't have a booking date.
 */
function checkCadAmount(activity, currency) {
  const { activityType, activityAmount, activityBookingDate } = activity;
  const debit = isDebit(activityType);
  if (activityAmount == null) {
    if (currency !== "USD")
      throw new ApiError(400, "Enter the booked CAD amount.");
    if (activityBookingDate)
      throw new ApiError(
        400,
        "Enter the booked CAD amount before setting its booking date."
      );
    return;
  }
  if (debit && activityAmount >= 0)
    throw new ApiError(400, "Enter a negative CAD debit.");
  if (!debit && activityAmount <= 0)
    throw new ApiError(400, "Enter a positive CAD credit.");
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

/**
 * Checks a whole activity row, clears what its type doesn't use and fills in
 * a CAD security's CAD amount when it was left empty (sending null for it
 * works it out again).
 */
async function prepareActivity(activity, connection) {
  checkDates(activity);
  clearUnusedFields(activity);
  const currency = await securityCurrency(activity, connection);
  checkTradeNumbers(activity);
  if (activity.activityAmount == null && currency === "CAD")
    activity.activityAmount = cadAmountFromFill(activity);
  checkCadAmount(activity, currency);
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
 * than were held on its date.
 */
function checkSalesCovered(activities) {
  portfolioAt(activities, "9999-12-31");
}

/** The stored row's columns, which a PATCH's fields are laid over. */
const storedColumns = (activity) =>
  Object.fromEntries(
    Object.keys(activityColumns).map((column) => [column, activity[column]])
  );

/**
 * Creates an activity (POST; with an `activityID` that isn't in use, an undo
 * restoring a deleted one) or changes one (PATCH, a partial row: the fields
 * it names, where null clears a field). The whole row is checked and the
 * account's ledger replayed before it is saved.
 *
 * @returns {Promise<Object>} The saved activity, as readActivities gives it.
 */
async function saveActivity(body, source, isNew) {
  const fields = pickColumns(body, activityColumns, {
    required: isNew ? ["portfolioAccountID", "activityDate", "activityType"] : [],
  });
  // A new activity may bring its old ID back (undo of a delete)
  let activityID =
    isNew && body.activityID == null ? null : id(body.activityID, "Activity");

  await transactionWrapper(async (connection) => {
    const accountIDs = await lockAccounts(connection);
    const existing =
      activityID == null ? undefined : await readActivity(activityID, connection);
    if (isNew && existing) throw new ApiError(400, "Activity ID already in use.");
    if (!isNew && !existing) throw new ApiError(404, "Activity not found.");

    const activity = { ...(existing && storedColumns(existing)), ...fields };
    if (!accountIDs.includes(activity.portfolioAccountID))
      throw new ApiError(400, "Choose an investment account.");
    await prepareActivity(activity, connection);

    if (isNew) {
      const row = activityID == null ? activity : { ...activity, activityID };
      const result = await tableInsert(
        "portfolioActivity",
        row,
        source,
        connection
      );
      activityID ??= result.insertId;
    } else {
      await tableUpdate(
        "portfolioActivity",
        { ...activity, activityID },
        "activityID",
        source,
        connection
      );
    }

    // The account it is in now, and the one it was moved from
    const touched = new Set([
      activity.portfolioAccountID,
      existing?.portfolioAccountID ?? activity.portfolioAccountID,
    ]);
    for (const accountID of touched)
      checkSalesCovered(await readActivities(accountID, connection));
  });
  return readActivity(activityID);
}

/**
 * Deletes activities, all or none. The ledgers are replayed without them
 * first, so a buy that a later sale needs can't be deleted.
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
    checkSalesCovered(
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

/** A holding's row for the page: the account's position plus its gains. */
function holdingRow(holding, account, security, priorHolding) {
  const { cost, value } = holding;
  const known = cost != null && value != null;
  return {
    ...holding,
    portfolioAccountID: account.portfolioAccountID,
    symbol: security.securitySymbol,
    name: security.securityName,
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
 * One account on `date` and the day before: its totals for the summary and
 * its holdings' rows.
 */
function accountSummary(account, activities, date, market, securities) {
  const previous = DateTime.fromISO(date).minus({ days: 1 }).toISODate();
  const now = marketOn(market, date);
  const before = marketOn(market, previous);
  const current = portfolioAt(activities, date, now.prices, now.usdToCad);
  const prior = portfolioAt(activities, previous, before.prices, before.usdToCad);

  const holdings = current.holdings.map((holding) =>
    holdingRow(
      holding,
      account,
      securities.get(holding.securityID),
      prior.holdings.find((old) => old.securityID === holding.securityID)
    )
  );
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
    dividendsThisYear: current.dividends[date.slice(0, 4)] ?? 0,
  };
  return { totals, holdings };
}

/**
 * Daily values per account from the first activity (at most five years back)
 * to `date`: `{ date, account<ID>: value or null }`.
 */
function historyRows(accounts, activities, date, market) {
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
 * `{ date, accounts, securities, activities, holdings, history, pricesAt }`.
 * `pricesAt` is the newest saved price's date.
 */
async function snapshot(date) {
  const [accounts, activities, market, securities] = await Promise.all([
    readAccounts(),
    readActivities(null),
    loadMarketData(date),
    querySql("SELECT * FROM security ORDER BY securitySymbol;"),
  ]);
  const byAccount = Map.groupBy(activities, (row) => row.portfolioAccountID);
  const bySecurity = new Map(securities.map((row) => [row.securityID, row]));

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
    history: historyRows(accounts, activities, date, market),
    pricesAt: market.prices.at(-1)?.priceDate ?? null,
  };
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
  readActivities,
  loadMarketData,
  saveAccount,
  deleteAccount,
  saveSecurity,
  saveActivity,
  deleteActivities,
  snapshot,
  balances,
};
