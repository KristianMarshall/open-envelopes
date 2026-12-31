// The sample budget's server (docs/code/sample-budget.md): answers every
// fetchWrapper call while the sample budget shows (utils/api.js loads this
// module on the first one). Reads come from the household (household.js),
// worked out by answers.js; the Portfolio from its recording (portfolio.js).
// Writes change only the rows in memory: transactions, envelope transfers,
// Got Paid and a new vendor work, so a tour can show money moving; anything
// else is refused with sampleRefusal's message, which pages show like any
// error. Nothing here ever reaches the network.

import { DateTime } from "luxon";
import ApiError from "../utils/ApiError";
import { choicesToBody, readChoicesCopy } from "../Theme/themeChoices";
import { sampleRefusal } from "./sampleMode";
import { buildHousehold } from "./household";
import * as answers from "./answers";
import { samplePortfolio, samplePriceHistory } from "./portfolio";

const today = () => DateTime.now().toISODate();
const db = buildHousehold(today());
const portfolio = samplePortfolio(today());

const isTrue = (value) => String(value) === "true";

// --- Writes --------------------------------------------------------------

// The columns a client may set, per table (as the backend's pickColumns
// maps), with the value a new row gets when one isn't sent
const TABLES = {
  transaction: {
    key: "transactionID",
    required: ["transactionDate", "transactionAmt", "categoryID", "accountID"],
    defaults: { vendorID: null, transactionMemo: null, transactionPending: 0 },
  },
  categoryTransfer: {
    key: "catTranID",
    required: ["catTranDate", "catTranAmt", "fromCategoryID", "toCategoryID"],
    defaults: { catTranMemo: null, catTranAutoTran: null, catTranExtra: 0 },
  },
  vendor: {
    key: "vendorID",
    required: ["vendorName"],
    defaults: { vendorDeleted: 0 },
  },
};

/** A value as the database keeps it: flags as 1 or 0, IDs and amounts as numbers (amounts in cents) */
function stored(column, value) {
  if (typeof value === "boolean") return value ? 1 : 0;
  if (value === null || !/(ID|Amt)$/.test(column)) return value;
  const number = Number(value);
  return column.endsWith("Amt") ? Math.round(number * 100) / 100 : number;
}

/** The body's values for the table's columns (others are dropped, as pages send grid-only fields) */
function pick(table, body) {
  const { key, required, defaults } = TABLES[table];
  const columns = [key, ...required, ...Object.keys(defaults)];
  return Object.fromEntries(
    columns
      .filter((column) => body?.[column] !== undefined)
      .map((column) => [column, stored(column, body[column])]),
  );
}

/** Adds a row (under its old ID when an undo sends one that is free) */
function insert(table, body) {
  const { key, required, defaults } = TABLES[table];
  const row = { ...defaults, ...pick(table, body) };
  const missing = required.find((column) => row[column] === undefined || row[column] === null);
  if (missing) throw new ApiError(400, `400: ${missing} is required.`);
  if (row[key] === undefined || db[table].some((other) => other[key] === row[key]))
    row[key] = Math.max(0, ...db[table].map((other) => other[key])) + 1;
  db[table].push(row);
  return { affectedRows: 1, insertId: row[key] };
}

function update(table, body) {
  const { key } = TABLES[table];
  const row = db[table].find((other) => other[key] === Number(body?.[key]));
  if (!row) throw new ApiError(400, "400: That row doesn't exist.");
  Object.assign(row, pick(table, body));
  return { affectedRows: 1, changedRows: 1 };
}

/** Deletes `{ id }` or `{ ids: [...] }` */
function remove(table, body) {
  const { key } = TABLES[table];
  const ids = (body?.ids ?? [body?.id]).map(Number);
  const before = db[table].length;
  db[table] = db[table].filter((row) => !ids.includes(row[key]));
  return { affectedRows: before - db[table].length };
}

function addVendor(body) {
  const name = String(body?.vendorName ?? "").trim().toLowerCase();
  if (db.vendor.some((vendor) => vendor.vendorName.toLowerCase() === name))
    throw new ApiError(400, "400: A vendor with this name exists.");
  return insert("vendor", body);
}

// An account's check against the bank; any other change of one is refused
function checkAccount({ accountID, accountCheckedDate, ...rest }) {
  const others = Object.keys(rest).filter((key) => key !== "today" && rest[key] !== undefined);
  const account = db.account.find((other) => other.accountID === accountID);
  if (others.length > 0 || accountCheckedDate === undefined || !account) throw sampleRefusal();
  account.accountCheckedDate = accountCheckedDate;
  return { affectedRows: 1 };
}

function gotPaid(body) {
  return answers.autoTransfers(db, body.date).map((transfer) => ({
    ...transfer,
    catTranID: insert("categoryTransfer", transfer).insertId,
  }));
}

// --- The routes ----------------------------------------------------------

// "METHOD path" → (searchParams, body) → the answer
const ROUTES = {
  // The main layout: a sample user in this browser's colours, a budget that
  // is set up, and no assistant or updates (their buttons stay hidden)
  "GET user": () => [
    {
      userID: 0,
      userFirstName: "Sample",
      userLastName: "household",
      userEmail: "sample",
      userAssistantApproval: "ask",
      userAssistantMemory: 0,
      ...choicesToBody(readChoicesCopy()),
      userGettingStartedOpened: 1,
      userGettingStartedHidden: 1,
    },
  ],
  "GET setup-progress": () => ({
    hasAccount: true,
    budgetAccounts: answers.accountList(db, true).length,
    hasBalance: true,
    hasEnvelopes: true,
    budgetedEnvelopes: 20,
    hasBudgets: true,
    hasPay: true,
    hasGotPaid: true,
    hasTransactions: true,
    hasNetWorth: true,
    hasPortfolio: true,
    hasHousehold: true,
    appInstalled: true,
    inviteToured: true,
    hasAskedAssistant: true,
    hasCheckedAccount: true,
    skipped: [],
  }),
  "GET assistant": () => ({ enabled: false, mcp: false }),
  "GET updates": () => ({ enabled: false, latest: null, timeZone: null, autoUpdate: null, backup: null }),

  "GET account": ({ filterDeleted }) => answers.accountList(db, isTrue(filterDeleted)),
  "GET account/balance": ({ filterHidden }) => answers.accountBalances(db, isTrue(filterHidden)),
  "GET account/settings": () => answers.accountSettings(db),
  "GET category": () => answers.categoryList(db),
  "GET category/balance": ({ filterHidden }) => answers.categoryBalances(db, isTrue(filterHidden)),
  "GET category/group": () => db.catGroup,
  "GET vendor": () => answers.vendorList(db),
  "GET settings/timeOptions": () => answers.timeOptionList(db),
  "GET dashboard": ({ endDate }) => answers.dashboard(db, endDate ?? today()),
  "GET transaction": () => answers.transactionList(db),
  "GET envelope-transfer": () => answers.categoryTransferList(db),
  "GET envelope-transfer/autoTransfer": ({ date }) => answers.autoTransfers(db, date ?? today()),
  "GET reports/account/activity": ({ endDate, filterCategories }) =>
    answers.accountActivity(
      db,
      endDate ?? today(),
      filterCategories ? String(filterCategories).split(",").map(Number) : [],
    ),
  "GET reports/account/balance": ({ endDate }) => answers.accountBalanceHistory(db, endDate ?? today()),
  "GET reports/networthReport": ({ endDate }) => answers.netWorthReport(db, endDate ?? today(), today()),
  "GET networth": () => db.netWorth,
  "GET networth/category": () => answers.netWorthCategoryList(db),

  "GET portfolio": () => portfolio.snapshot,
  "GET portfolio/holding-history": ({ account } = {}) =>
    account === undefined || account === null ? portfolio.holdingHistory : portfolio.accountHistories[account],
  "GET portfolio/price-history": ({ security, range, date }) =>
    samplePriceHistory(portfolio, Number(security), range, date),
  "GET portfolio/balances": () => portfolio.balances,
  "GET portfolio/accounts": () => portfolio.accounts,
  // Nothing to fetch: the recording's prices run to today
  "POST portfolio/refresh": () => ({ failed: [] }),

  "POST transaction": (_, body) => insert("transaction", body),
  "PATCH transaction": (_, body) => update("transaction", body),
  "DELETE transaction": (_, body) => remove("transaction", body),
  "POST envelope-transfer": (_, body) => insert("categoryTransfer", body),
  "PATCH envelope-transfer": (_, body) => update("categoryTransfer", body),
  "DELETE envelope-transfer": (_, body) => remove("categoryTransfer", body),
  "POST envelope-transfer/autoTransfer": (_, body) => gotPaid(body),
  "POST vendor": (_, body) => addVendor(body),
  "PATCH account": (_, body) => checkAccount(body),
};

/**
 * Answers a fetchWrapper call (`url` is the API path, without /api/) with a
 * copy of what the server would send, or throws an ApiError.
 */
export async function answer({ method, url, searchParams, body }) {
  const path = url.replace(/^\//, "").split("?")[0];
  const route = ROUTES[`${method} ${path}`];
  if (!route) throw sampleRefusal();
  // The body as the server would read it (dates as text, no undefined keys)
  const sent = body === undefined ? undefined : JSON.parse(JSON.stringify(body));
  // A copy: loaders change what they get (the Dashboard's adds headings)
  return structuredClone(route(searchParams, sent));
}
