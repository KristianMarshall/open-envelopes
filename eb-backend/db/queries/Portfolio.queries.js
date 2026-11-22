// Portfolio accounts, activity writes and saved-price valuations.
const { DateTime } = require("luxon");
const ApiError = require("../../utils/ApiError");
const c = require("../../utils/pickColumns");
const { portfolioAt } = require("../../utils/portfolio");
const { querySql, tableInsert, tableUpdate, tableDelete, transactionWrapper } = require("../db");

const accountColumns = { portfolioAccountName: (value, name) => c.text(255, { allowEmpty: false })(value, name).trim(), portfolioAccountHidden: c.flag };
const types = ["deposit", "withdrawal", "buy", "sell", "dividend"];
const choose = (options) => (value, name) => {
  if (!options.includes(value)) throw new ApiError(400, `Invalid ${name}.`);
  return value;
};
const decimal = (whole, scale) => (value, name) => {
  const number = c.amount(whole + 2)(value, name);
  const units = Math.round(number * 10 ** scale);
  if (!Number.isSafeInteger(units) || Math.abs(units / 10 ** scale) >= 10 ** whole) throw new ApiError(400, `${name} is too large.`);
  return units / 10 ** scale;
};
const fillTime = (value, name) => {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(value) || !DateTime.fromISO(value, { setZone: true }).isValid)
    throw new ApiError(400, `${name} must include a time and UTC offset.`);
  return value;
};
const activityColumns = {
  portfolioAccountID: c.id, activityDate: c.date, activityType: choose(types), securityID: c.nullable(c.id),
  activityQuantity: c.nullable(decimal(12, 6)), activityPrice: c.nullable(decimal(10, 4)), activityFee: c.nullable(decimal(8, 2)),
  activityNativeAmount: c.nullable(decimal(10, 4)), activityFillTime: c.nullable(fillTime), activityAmount: c.nullable(decimal(10, 2)),
  activityBookingDate: c.nullable(c.date), activityConversionRate: c.nullable(decimal(6, 6)),
  activityConversionMemo: c.nullable(c.text()), activityMemo: c.nullable(c.text()),
};
const dateColumn = (field) => `DATE_FORMAT(${field}, '%Y-%m-%d') AS ${field}`;
const activitySQL = `SELECT a.*, ${dateColumn("activityDate")}, ${dateColumn("activityBookingDate")}, securitySymbol, securityName, securityCurrency
   FROM portfolioActivity a LEFT JOIN security USING (securityID)`;
const readAccounts = (connection) => querySql("SELECT * FROM portfolioAccount WHERE NOT portfolioAccountDeleted ORDER BY portfolioAccountName, portfolioAccountID", [], connection);
const readActivities = (id, connection) => querySql(`${activitySQL} ${id == null ? "" : "WHERE a.portfolioAccountID = ?"} ORDER BY activityDate, activityID`, id == null ? [] : [id], connection);

async function saveAccount(body, source, isNew) {
  const data = c.pickColumns(body, accountColumns, { required: isNew ? ["portfolioAccountName"] : [] });
  if (isNew) return tableInsert("portfolioAccount", data, source);
  const id = c.id(body.portfolioAccountID, "Portfolio account");
  if (!(await readAccounts()).some((account) => account.portfolioAccountID === id)) throw new ApiError(404, "Investment account not found.");
  return tableUpdate("portfolioAccount", { ...data, portfolioAccountID: id }, "portfolioAccountID", source);
}

async function saveSecurity(body, source) {
  const clean = c.pickColumns(body, {
    securitySymbol(value) {
      if (typeof value !== "string" || !/^[A-Za-z0-9.^=-]{1,20}$/.test(value.trim())) throw new ApiError(400, "Enter a valid ticker symbol.");
      return value.trim().toUpperCase();
    },
    securityName: c.text(255, { allowEmpty: false }), securityCurrency: choose(["CAD", "USD"]), securityType: c.nullable(c.text(32)),
  }, { required: ["securitySymbol", "securityName", "securityCurrency"] });
  const [existing] = await querySql("SELECT * FROM security WHERE securitySymbol = ?", [clean.securitySymbol]);
  if (existing) {
    if (existing.securityCurrency !== clean.securityCurrency) throw new ApiError(400, "That symbol is listed with another currency.");
    return existing;
  }
  const result = await tableInsert("security", clean, source);
  return { ...clean, securityID: result.insertId };
}

async function lockAccounts(connection) {
  return querySql("SELECT portfolioAccountID FROM portfolioAccount WHERE NOT portfolioAccountDeleted ORDER BY portfolioAccountID FOR UPDATE", [], connection);
}

async function prepareActivity(data, connection) {
  const type = data.activityType;
  const trade = type === "buy" || type === "sell";
  const usesSecurity = trade || type === "dividend";
  if (data.activityFillTime && !data.activityFillTime.startsWith(`${data.activityDate}T`)) throw new ApiError(400, "Fill time must be on the activity date.");
  if (data.activityBookingDate && data.activityBookingDate < data.activityDate) throw new ApiError(400, "CAD booking date cannot precede the activity date.");
  let security;
  if (usesSecurity) {
    [security] = await querySql("SELECT securityCurrency FROM security WHERE securityID = ?", [data.securityID ?? null], connection);
    if (!security) throw new ApiError(400, "Choose a security.");
  } else {
    data.securityID = null;
  }
  if (trade && (!(data.activityQuantity > 0) || !(data.activityPrice > 0))) throw new ApiError(400, "Enter positive shares and a positive price.");
  if (!trade) {
    data.activityQuantity = null;
    data.activityPrice = null;
  }
  if (!usesSecurity) for (const field of ["activityNativeAmount", "activityFee", "activityConversionRate", "activityConversionMemo"]) data[field] = null;
  if (data.activityFee < 0 || (data.activityNativeAmount != null && !(data.activityNativeAmount > 0)) || (data.activityConversionRate != null && !(data.activityConversionRate > 0)))
    throw new ApiError(400, "Enter positive amounts and rates and a nonnegative fee.");
  const debit = type === "buy" || type === "withdrawal";
  if (security?.securityCurrency !== "USD" && data.activityAmount == null && usesSecurity) {
    const gross = data.activityNativeAmount ?? (trade ? data.activityQuantity * data.activityPrice : null);
    if (gross != null) data.activityAmount = decimal(10, 2)((debit ? -gross : gross) - (data.activityFee ?? 0), "CAD amount");
  }
  if (data.activityAmount == null ? security?.securityCurrency !== "USD" || data.activityBookingDate : debit ? data.activityAmount >= 0 : data.activityAmount <= 0)
    throw new ApiError(400, debit ? "Enter a negative CAD debit." : "Enter a positive CAD credit.");
}

async function saveActivity(body, source, isNew) {
  const input = c.pickColumns(body, activityColumns, { required: isNew ? ["portfolioAccountID", "activityDate", "activityType"] : [] });
  let id = isNew && body.activityID == null ? null : c.id(body.activityID, "Activity");
  let saved;
  await transactionWrapper(async (connection) => {
    const accounts = await lockAccounts(connection);
    const [existing] = id == null ? [] : await querySql(`${activitySQL} WHERE activityID = ?`, [id], connection);
    if (isNew && existing) throw new ApiError(400, "Activity ID already in use.");
    if (!isNew && !existing) throw new ApiError(404, "Activity not found.");
    const data = { ...c.pickColumns(existing ?? {}, activityColumns), ...input };
    if (!accounts.some((account) => account.portfolioAccountID === data.portfolioAccountID)) throw new ApiError(400, "Choose an investment account.");
    await prepareActivity(data, connection);
    if (isNew) {
      const result = await tableInsert("portfolioActivity", { ...data, ...(id != null && { activityID: id }) }, source, connection);
      id ??= result.insertId;
    } else {
      await tableUpdate("portfolioActivity", { ...data, activityID: id }, "activityID", source, connection);
    }
    for (const accountID of new Set([data.portfolioAccountID, existing?.portfolioAccountID].filter(Boolean)))
      portfolioAt(await readActivities(accountID, connection), "9999-12-31");
    [saved] = await querySql(`${activitySQL} WHERE activityID = ?`, [id], connection);
  });
  return saved;
}

async function deleteActivities(ids, source) {
  await transactionWrapper(async (connection) => {
    await lockAccounts(connection);
    const rows = await querySql("SELECT activityID, portfolioAccountID FROM portfolioActivity WHERE activityID IN (?)", [ids], connection);
    if (rows.length !== ids.length) throw new ApiError(400, "An activity no longer exists.");
    for (const id of ids) await tableDelete("portfolioActivity", "activityID", id, source, connection);
    for (const accountID of new Set(rows.map((row) => row.portfolioAccountID))) portfolioAt(await readActivities(accountID, connection), "9999-12-31");
  });
  return { affectedRows: ids.length };
}

async function loadMarketData(date, connection) {
  const [prices, rates] = await Promise.all([
    querySql(`SELECT securityID, ${dateColumn("priceDate")}, priceClose FROM securityPrice WHERE priceDate <= ? ORDER BY priceDate`, [date], connection),
    querySql(`SELECT ${dateColumn("rateDate")}, rateToCad FROM fxRate WHERE rateDate <= ? ORDER BY rateDate`, [date], connection),
  ]);
  return { prices, rates };
}

function valueAt(activities, date, market) {
  const prices = new Map();
  for (const row of market.prices) {
    if (row.priceDate > date) break;
    prices.set(row.securityID, row.priceClose);
  }
  const rate = market.rates.findLast((row) => row.rateDate <= date)?.rateToCad ?? null;
  return portfolioAt(activities, date, prices, rate);
}

async function snapshot(date, balancesOnly = false) {
  const allAccounts = await readAccounts();
  const accounts = balancesOnly ? allAccounts.filter((account) => !account.portfolioAccountHidden) : allAccounts;
  if (balancesOnly && !accounts.length) return [];
  const [activityRows, market, securities] = await Promise.all([
    readActivities(), loadMarketData(date), balancesOnly ? [] : querySql("SELECT * FROM security ORDER BY securitySymbol"),
  ]);
  const byAccount = Map.groupBy(activityRows, (row) => row.portfolioAccountID);
  const bySecurity = new Map(securities.map((row) => [row.securityID, row]));
  const holdings = [];
  const previous = DateTime.fromISO(date).minus({ days: 1 }).toISODate();
  const year = date.slice(0, 4);
  const totals = accounts.map((account) => {
    const activities = byAccount.get(account.portfolioAccountID) ?? [];
    const current = valueAt(activities, date, market);
    if (balancesOnly) return { ...account, value: current.value };
    const prior = valueAt(activities, previous, market);
    const deposits = activities.filter((row) => ["deposit", "withdrawal"].includes(row.activityType) && (row.activityBookingDate ?? row.activityDate) === date).reduce((sum, row) => sum + row.activityAmount, 0);
    for (const row of current.holdings) {
      const security = bySecurity.get(row.securityID);
      const rate = row.currency === "USD" ? market.rates.at(-1)?.rateToCad : 1;
      const priorHolding = prior.holdings.find((old) => old.securityID === row.securityID);
      holdings.push({ ...row, portfolioAccountID: account.portfolioAccountID, symbol: security.securitySymbol, name: security.securityName,
        avgCost: row.cost == null || rate == null ? null : row.cost / row.shares / rate,
        gain: row.cost == null || row.value == null ? null : row.value - row.cost,
        gainPct: row.cost && row.value != null ? (row.value - row.cost) / row.cost : null,
        today: priorHolding?.value != null && row.value != null ? row.value - priorHolding.value : null,
      });
    }
    const unrealized = current.holdings.reduce((sum, row) => sum + row.value - row.cost, 0);
    const realized = Object.values(current.realized).reduce((sum, amount) => sum + amount, 0);
    return { ...account, cash: current.cash, value: current.value,
      today: current.value == null || prior.value == null ? null : current.value - prior.value - deposits,
      totalGain: current.value == null ? null : unrealized + realized,
      dividendsThisYear: current.dividends[year] ?? 0,
    };
  });
  if (balancesOnly) return totals;
  const start = activityRows[0]?.activityDate;
  const history = [];
  if (start && start <= date) {
    const end = DateTime.fromISO(date);
    const from = DateTime.max(DateTime.fromISO(start), end.minus({ years: 5 }));
    for (let day = from; day <= end; day = day.plus({ days: 1 })) {
      const cutoff = day.toISODate();
      history.push({ date: cutoff, ...Object.fromEntries(accounts.map(({ portfolioAccountID: id }) => [`account${id}`, valueAt(byAccount.get(id) ?? [], cutoff, market).value])) });
    }
  }
  return { date, accounts: totals, securities, activities: activityRows, holdings, history, pricesAt: market.prices.at(-1)?.priceDate ?? null };
}

module.exports = { readAccounts, readActivities, saveAccount, saveSecurity, saveActivity, deleteActivities, loadMarketData, valueAt, snapshot };
