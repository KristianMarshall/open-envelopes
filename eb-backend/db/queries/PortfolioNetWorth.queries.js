// Writes a linked investment account's month-end values as entries of its
// Net Worth item. Linking first previews the manual entries it would replace
// (previewLink) and confirms with the preview's token (link), so a changed
// preview needs a new look; syncLinked then keeps the generated entries
// current after activities or prices change. Generated entries carry
// portfolioAccountID, which makes them read-only (NetWorth.queries.js);
// unlinking makes them ordinary manual entries again.
const { createHash } = require("node:crypto");
const { DateTime } = require("luxon");
const ApiError = require("../../utils/ApiError");
const { valueHistory } = require("../../utils/portfolio");
const {
  querySql,
  tableInsert,
  tableUpdate,
  tableDelete,
  transactionWrapper,
} = require("../db");
const { readActivities, loadMarketData } = require("./Portfolio.queries");

// netWorthAmt is DECIMAL(12, 2)
const MAX_AMOUNT = 1e10;

const monthEnd = (date) => DateTime.fromISO(date).endOf("month").toISODate();

/** Locks an account that isn't deleted and returns it. */
async function lockAccount(accountID, connection) {
  const [account] = await querySql(
    `SELECT * FROM portfolioAccount
     WHERE portfolioAccountID = ? AND NOT portfolioAccountDeleted FOR UPDATE;`,
    [accountID],
    connection
  );
  if (!account) throw new ApiError(404, "Investment account not found.");
  return account;
}

/**
 * Checks that the item is an active asset that no other account is linked
 * to.
 */
async function checkItem(accountID, itemID, connection) {
  const [item] = await querySql(
    `SELECT netWorthCatType, netWorthCatDeleted FROM netWorthCategory
     WHERE netWorthCatID = ? FOR UPDATE;`,
    [itemID],
    connection
  );
  if (item?.netWorthCatType !== "asset" || item.netWorthCatDeleted)
    throw new ApiError(400, "Choose an active Net Worth asset.");

  const [linked] = await querySql(
    "SELECT portfolioAccountID FROM portfolioAccount WHERE netWorthCatID = ?;",
    [itemID],
    connection
  );
  if (linked && linked.portfolioAccountID !== accountID)
    throw new ApiError(
      400,
      "This item is already linked to another investment account."
    );
}

/**
 * The account's value at each completed month end (before `today`'s month)
 * from its first activity. Months whose value is incomplete, negative or too
 * large for an entry are left out.
 *
 * @returns {Promise<{firstDate: string|undefined, values: Map<string, number>}>}
 */
async function monthEndValues(accountID, today, connection) {
  const activities = await readActivities(accountID, connection);
  const firstDate = activities[0]?.activityDate;
  const values = new Map();
  if (!firstDate) return { firstDate, values };

  const dates = [];
  const thisMonth = DateTime.fromISO(today).startOf("month");
  let month = DateTime.fromISO(firstDate).startOf("month");
  for (; month < thisMonth; month = month.plus({ months: 1 }))
    dates.push(month.endOf("month").toISODate());

  const market = await loadMarketData(today, connection);
  for (const point of valueHistory(activities, [accountID], dates, market)) {
    const value = point.values.get(accountID);
    if (value != null && value >= 0 && value < MAX_AMOUNT)
      values.set(point.date, value);
  }
  return { firstDate, values };
}

/** The item's entries, locked. */
function readItemEntries(itemID, connection) {
  return querySql(
    `SELECT netWorthID, netWorthDate, netWorthAmt, netWorthMemo,
            portfolioAccountID
     FROM netWorth WHERE netWorthCatID = ? ORDER BY netWorthID FOR UPDATE;`,
    [itemID],
    connection
  );
}

/**
 * What linking or syncing would do: the account's month-end values, the
 * item's entries, and its manual entries in months that have a value (from
 * the first activity on), which a link replaces and a sync leaves alone.
 */
async function planFor(accountID, itemID, today, connection) {
  await checkItem(accountID, itemID, connection);
  const { firstDate, values } = await monthEndValues(
    accountID,
    today,
    connection
  );
  const entries = await readItemEntries(itemID, connection);
  const replaced = entries.filter(
    (entry) =>
      entry.portfolioAccountID == null &&
      firstDate != null &&
      entry.netWorthDate >= firstDate &&
      values.has(monthEnd(entry.netWorthDate))
  );
  return { accountID, itemID, firstDate, values, entries, replaced };
}

/**
 * A token for what a preview showed: a link is refused unless it matches,
 * so it needs a new preview when anything in it changed.
 */
function previewToken(account, itemID, today, replaced) {
  const shown = [account.portfolioAccountID, account.netWorthCatID, itemID];
  return createHash("sha256")
    .update(JSON.stringify([...shown, today, replaced]))
    .digest("hex");
}

/** Makes the account's generated entries ordinary manual ones. */
async function releaseEntries(accountID, source, connection) {
  const entries = await querySql(
    "SELECT netWorthID FROM netWorth WHERE portfolioAccountID = ? FOR UPDATE;",
    [accountID],
    connection
  );
  for (const { netWorthID } of entries)
    await tableUpdate(
      "netWorth",
      { netWorthID, portfolioAccountID: null },
      "netWorthID",
      source,
      connection
    );
}

/**
 * Writes the plan's month-end values as the account's generated entries:
 * adds the missing ones and updates changed amounts, skipping `skipMonths`
 * (month-end dates). A generated entry from before the account's first
 * activity is deleted, since the account held nothing then (a funding envelope
 * was unlinked, or its earliest transaction moved). One whose month has no
 * value any more for another reason (it became incomplete) is left as it is.
 */
async function writeValues(plan, skipMonths, source, connection) {
  const { accountID, itemID } = plan;
  const generated = new Map(
    plan.entries
      .filter((entry) => entry.portfolioAccountID === accountID)
      .map((entry) => [entry.netWorthDate, entry])
  );
  for (const [netWorthDate, { netWorthID }] of generated)
    if (plan.firstDate == null || netWorthDate < plan.firstDate)
      await tableDelete("netWorth", "netWorthID", netWorthID, source, connection);
  for (const [netWorthDate, netWorthAmt] of plan.values) {
    if (skipMonths.has(netWorthDate)) continue;
    const entry = generated.get(netWorthDate);
    if (!entry)
      await tableInsert(
        "netWorth",
        {
          netWorthCatID: itemID,
          portfolioAccountID: accountID,
          netWorthDate,
          netWorthAmt,
        },
        source,
        connection
      );
    else if (entry.netWorthAmt !== netWorthAmt)
      await tableUpdate(
        "netWorth",
        { netWorthID: entry.netWorthID, netWorthAmt },
        "netWorthID",
        source,
        connection
      );
  }
}

/**
 * What linking the account to the item would replace: `{ token, entries }`,
 * the manual entries that would be deleted and the token link needs.
 */
async function previewLink(accountID, itemID, today) {
  const account = await lockAccount(accountID);
  const plan = await planFor(accountID, itemID, today);
  return {
    token: previewToken(account, itemID, today, plan.replaced),
    entries: plan.replaced,
  };
}

/**
 * Links the account to the item: deletes the manual entries the preview
 * showed and writes the month-end values. A link to another item first
 * releases the old item's generated entries.
 *
 * @throws {ApiError} 400 when the preview changed since `token` was given.
 */
async function link(accountID, itemID, today, token, source) {
  await transactionWrapper(async (connection) => {
    const account = await lockAccount(accountID, connection);
    const plan = await planFor(accountID, itemID, today, connection);
    if (previewToken(account, itemID, today, plan.replaced) !== token)
      throw new ApiError(
        400,
        "The preview changed. Review the entries again before confirming."
      );

    if (account.netWorthCatID != null && account.netWorthCatID !== itemID)
      await releaseEntries(accountID, source, connection);
    for (const { netWorthID } of plan.replaced)
      await tableDelete(
        "netWorth",
        "netWorthID",
        netWorthID,
        source,
        connection
      );
    await writeValues(plan, new Set(), source, connection);
    await tableUpdate(
      "portfolioAccount",
      { portfolioAccountID: accountID, netWorthCatID: itemID },
      "portfolioAccountID",
      source,
      connection
    );
  });
  return { netWorthCatID: itemID };
}

/** Unlinks the account; its generated entries become manual ones. */
async function unlink(accountID, source) {
  await transactionWrapper(async (connection) => {
    await lockAccount(accountID, connection);
    await releaseEntries(accountID, source, connection);
    await tableUpdate(
      "portfolioAccount",
      { portfolioAccountID: accountID, netWorthCatID: null },
      "portfolioAccountID",
      source,
      connection
    );
  });
  return { netWorthCatID: null };
}

/**
 * Brings every linked account's generated entries up to date, each in its
 * own transaction. A month with a manual entry of the item is left alone.
 *
 * @param {string} today - The user's local date; months before its month count.
 */
async function syncLinked(today, source) {
  const accounts = await querySql(
    `SELECT portfolioAccountID FROM portfolioAccount
     WHERE netWorthCatID IS NOT NULL AND NOT portfolioAccountDeleted;`
  );
  for (const { portfolioAccountID: accountID } of accounts)
    await transactionWrapper(async (connection) => {
      const account = await lockAccount(accountID, connection);
      const itemID = account.netWorthCatID;
      if (itemID == null) return; // unlinked since the list was read
      const plan = await planFor(accountID, itemID, today, connection);
      const manualMonths = new Set(
        plan.replaced.map((entry) => monthEnd(entry.netWorthDate))
      );
      await writeValues(plan, manualMonths, source, connection);
    });
  return { synced: accounts.length };
}

module.exports = { lockAccount, previewLink, link, unlink, syncLinked };
