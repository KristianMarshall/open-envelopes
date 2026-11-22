// Preview and sync complete portfolio month-end valuations to Net Worth.
const { createHash } = require("node:crypto");
const { DateTime } = require("luxon");
const ApiError = require("../../utils/ApiError");
const { querySql, tableInsert, tableUpdate, tableDelete, transactionWrapper } = require("../db");
const { readActivities, loadMarketData, valueAt } = require("./Portfolio.queries");

async function accountForUpdate(id, connection) {
  const [account] = await querySql("SELECT * FROM portfolioAccount WHERE portfolioAccountID = ? AND NOT portfolioAccountDeleted FOR UPDATE", [id], connection);
  if (!account) throw new ApiError(404, "Investment account not found.");
  return account;
}

async function planFor(id, item, today, connection) {
  const [category] = await querySql("SELECT netWorthCatType, netWorthCatDeleted FROM netWorthCategory WHERE netWorthCatID = ? FOR UPDATE", [item], connection);
  if (category?.netWorthCatType !== "asset" || category.netWorthCatDeleted) throw new ApiError(400, "Choose an active Net Worth asset.");
  const [linked] = await querySql("SELECT portfolioAccountID FROM portfolioAccount WHERE netWorthCatID = ?", [item], connection);
  if (linked && linked.portfolioAccountID !== id) throw new ApiError(400, "This item is already linked to another investment account.");
  const activities = await readActivities(id, connection);
  const start = activities[0]?.activityDate;
  const values = new Map();
  if (start) {
    const end = DateTime.fromISO(today).startOf("month");
    const market = await loadMarketData(today, connection);
    for (let month = DateTime.fromISO(start).startOf("month"); month < end; month = month.plus({ months: 1 })) {
      const date = month.endOf("month").toISODate();
      const { value } = valueAt(activities, date, market);
      if (value != null && value >= 0 && value < 1e10) values.set(date, value);
    }
  }
  const existing = await querySql(`SELECT netWorthID, DATE_FORMAT(netWorthDate, '%Y-%m-%d') AS netWorthDate, netWorthAmt, netWorthMemo, portfolioAccountID
    FROM netWorth WHERE netWorthCatID = ? ORDER BY netWorthID FOR UPDATE`, [item], connection);
  const monthEnd = (date) => DateTime.fromISO(date).endOf("month").toISODate();
  const entries = existing.filter((row) => row.portfolioAccountID == null && start && row.netWorthDate >= start && values.has(monthEnd(row.netWorthDate)));
  return { existing, entries, values };
}

const tokenFor = (account, item, today, entries) => createHash("sha256").update(JSON.stringify([account.portfolioAccountID, account.netWorthCatID, item, today, entries])).digest("hex");

async function releaseRows(id, source, connection) {
  const rows = await querySql("SELECT netWorthID FROM netWorth WHERE portfolioAccountID = ? FOR UPDATE", [id], connection);
  for (const { netWorthID } of rows) await tableUpdate("netWorth", { netWorthID, portfolioAccountID: null }, "netWorthID", source, connection);
}

async function writePlan(id, item, plan, source, connection, replace) {
  const conflicts = new Set(plan.entries.map((row) => DateTime.fromISO(row.netWorthDate).endOf("month").toISODate()));
  if (replace) for (const { netWorthID } of plan.entries) await tableDelete("netWorth", "netWorthID", netWorthID, source, connection);
  const generated = new Map(plan.existing.filter(({ portfolioAccountID }) => portfolioAccountID === id).map((row) => [row.netWorthDate, row]));
  for (const [netWorthDate, netWorthAmt] of plan.values) {
    if (!replace && conflicts.has(netWorthDate)) continue;
    const row = generated.get(netWorthDate);
    if (!row) await tableInsert("netWorth", { netWorthCatID: item, portfolioAccountID: id, netWorthDate, netWorthAmt }, source, connection);
    else if (row.netWorthAmt !== netWorthAmt) await tableUpdate("netWorth", { netWorthID: row.netWorthID, netWorthAmt }, "netWorthID", source, connection);
  }
}

async function changeLink(id, item, today, token, source, preview = false) {
  let result;
  await transactionWrapper(async (connection) => {
    const account = await accountForUpdate(id, connection);
    if (item == null) {
      await releaseRows(id, source, connection);
    } else {
      const plan = await planFor(id, item, today, connection);
      const expected = tokenFor(account, item, today, plan.entries);
      if (preview) {
        result = { token: expected, entries: plan.entries };
        return;
      }
      if (expected !== token) throw new ApiError(400, "The preview changed. Review the entries again before confirming.");
      if (account.netWorthCatID != null && account.netWorthCatID !== item) await releaseRows(id, source, connection);
      await writePlan(id, item, plan, source, connection, true);
    }
    await tableUpdate("portfolioAccount", { portfolioAccountID: id, netWorthCatID: item }, "portfolioAccountID", source, connection);
    result = { netWorthCatID: item };
  });
  return result;
}

async function syncLinked(today, source) {
  const accounts = await querySql("SELECT portfolioAccountID FROM portfolioAccount WHERE netWorthCatID IS NOT NULL AND NOT portfolioAccountDeleted");
  for (const { portfolioAccountID: id } of accounts) {
    await transactionWrapper(async (connection) => {
      const account = await accountForUpdate(id, connection);
      if (account.netWorthCatID == null) return;
      const plan = await planFor(id, account.netWorthCatID, today, connection);
      await writePlan(id, account.netWorthCatID, plan, source, connection, false);
    });
  }
  return { synced: accounts.length };
}

module.exports = { changeLink, syncLinked };
