// Assistant tools that read the Portfolio (investment accounts valued from a
// log of activities, in CAD): the accounts and holdings, one holding's
// figures and history, the activity log, value over time, securities, and
// what a funding or Net Worth link would do.
// The tools that change it are in portfolioChanges.js.
const ApiError = require("../../utils/ApiError");
const { localToday } = require("../../utils/common");
const portfolio = require("../../db/queries/Portfolio.queries");
const netWorthLink = require("../../db/queries/PortfolioNetWorth.queries");
const { portfolioFunding } = require("../../db/queries");
const { search } = require("../../Services/prices.service");
const { z, isoDate, rowID, limit } = require("./schemas");

const ACTIVITY_TYPES = [
  "buy",
  "sell",
  "deposit",
  "withdrawal",
  "dividend",
  "split",
];
// The most points portfolio_value_history returns
const MAX_POINTS = 400;

const INCOMPLETE =
  "A value of null is incomplete (a saved price, USD/CAD rate or CAD amount " +
  "is missing), never 0: say so instead of adding it up. ";

const accountNotFound = () =>
  new ApiError(404, "Investment account not found.");

/** Keeps the rows of one account, or all without an ID. */
const ofAccount = (rows, accountID) =>
  accountID == null
    ? rows
    : rows.filter((row) => row.portfolioAccountID === accountID);

/** An activity under the argument names the change tools take. */
const activityRow = (accountNames) => (row) => ({
  activityID: row.activityID,
  // From the funding envelope: changed with the transaction tools
  ...(row.activityID == null && {
    fromBudget: true,
    transactionID: row.transactionID,
  }),
  portfolioAccountID: row.portfolioAccountID,
  account: accountNames.get(row.portfolioAccountID),
  date: row.activityDate,
  type: row.activityType,
  securityID: row.securityID,
  symbol: row.securitySymbol,
  shares: row.activityQuantity,
  price: row.activityPrice,
  splitNew: row.activitySplitNew,
  splitOld: row.activitySplitOld,
  fee: row.activityFee,
  fillAmount: row.activityNativeAmount,
  fillTime: row.activityFillTime,
  amount: row.activityAmount,
  settlementDate: row.activityBookingDate,
  usdCadRate: row.activityConversionRate,
  conversionMemo: row.activityConversionMemo,
  memo: row.activityMemo,
});

/** The last point of each month in `points` (the newest may be mid-month). */
const monthEnds = (points) =>
  points.filter(
    (point, index) =>
      points[index + 1]?.date.slice(0, 7) !== point.date.slice(0, 7)
  );

/** A history point as `{ date, total, values: { <account name>: value } }`. */
const valuePoint = (accounts) => (point) => {
  const values = accounts.map((account) => point[`account${account.portfolioAccountID}`]);
  const known = values.every((value) => value != null);
  return {
    date: point.date,
    total: known
      ? values.reduce((cents, value) => cents + Math.round(value * 100), 0) / 100
      : null,
    values: Object.fromEntries(
      accounts.map((account, index) => [account.portfolioAccountName, values[index]])
    ),
  };
};

/** Dollar amounts added up in cents, or null when any is null. */
const sumOrNull = (values) =>
  values.includes(null)
    ? null
    : values.reduce((cents, value) => cents + Math.round(value * 100), 0) / 100;

/**
 * One security's figures over the accounts in view: its holdings' rows (one
 * per account that holds it) and sold rows (accounts that no longer do).
 */
function holdingTotals(held, sold) {
  const value = sumOrNull(held.map((row) => row.value));
  const cost = sumOrNull(held.map((row) => row.cost));
  const gain = value == null || cost == null ? null : sumOrNull([value, -cost]);
  const all = [...held, ...sold];
  const realized = sumOrNull(all.map((row) => row.realized));
  const dividends = sumOrNull(all.map((row) => row.dividends));
  return {
    shares: held.reduce((shares, row) => shares + row.shares, 0),
    value,
    cost,
    gain,
    gainPct: gain == null || !cost ? null : gain / cost,
    today: sumOrNull(held.map((row) => row.today)),
    realized,
    dividends,
    totalReturn: sumOrNull([gain ?? (held.length ? null : 0), realized, dividends]),
    heldSince: held.map((row) => row.since).sort()[0] ?? null,
    soldOn: held.length ? null : sold.map((row) => row.soldOn).sort().at(-1) ?? null,
  };
}

module.exports = [
  {
    name: "get_portfolio",
    description:
      "The investment accounts on a date (default today), in CAD: each " +
      "account's value, cash, pendingCash (booked later), today (the day's " +
      "change), totalGain, realizedThisYear and dividendsThisYear, and its " +
      "holdings (securityID, symbol, shares, price and avgCost in the " +
      "security's own currency; value, cost, gain and today in CAD; gainPct " +
      "as a fraction). " +
      INCOMPLETE +
      "pricesAt is the newest saved price's date. Holdings are valued from " +
      "saved prices; refresh_portfolio_prices fetches new ones. splitHints " +
      "are stock splits Yahoo lists for a security an account held, that the " +
      "account has no Split activity for (portfolioAccountID, securityID, " +
      "symbol, splitDate, splitNew new shares for splitOld old): its value is " +
      "too low from splitDate until one is added.",
    input: z.object({
      date: isoDate("date").optional(),
      portfolioAccountID: rowID("portfolioAccountID").optional(),
    }),
    readOnly: true,
    run: async ({ date, portfolioAccountID }, ctx) => {
      const snapshot = await portfolio.snapshot(date ?? ctx.today);
      const accounts = ofAccount(snapshot.accounts, portfolioAccountID);
      if (portfolioAccountID != null && !accounts.length)
        throw accountNotFound();
      return {
        date: snapshot.date,
        pricesAt: snapshot.pricesAt,
        accounts,
        holdings: ofAccount(snapshot.holdings, portfolioAccountID),
        splitHints: ofAccount(snapshot.splitHints, portfolioAccountID),
      };
    },
  },
  {
    name: "get_holding",
    description:
      "One security in the Portfolio, held or sold, in all investment " +
      "accounts added together or in one (portfolioAccountID), on a date " +
      "(default today), in CAD: total (shares, value, cost (what was " +
      "invested in what is held), gain and gainPct (unrealized, a fraction), " +
      "today (the day's change), realized and dividends (all time), " +
      "totalReturn (the three together), heldSince, and soldOn when no " +
      "account holds it any more), byAccount (each account's holding, with " +
      "price and avgCost in the security's own currency), sold (accounts " +
      "that sold it all) and history (value and cost at each month end; the " +
      "last point is the date). " +
      INCOMPLETE +
      "Pair it with web search for news about the security.",
    input: z.object({
      securityID: rowID("securityID").describe("From get_portfolio or list_securities."),
      portfolioAccountID: rowID("portfolioAccountID").optional(),
      date: isoDate("date").optional(),
    }),
    readOnly: true,
    run: async ({ securityID, portfolioAccountID, date }, ctx) => {
      const snapshot = await portfolio.snapshot(date ?? ctx.today);
      const security = snapshot.securities.find(
        (row) => row.securityID === securityID
      );
      if (!security) throw new ApiError(404, "Security not found.");
      const accounts = ofAccount(snapshot.accounts, portfolioAccountID);
      if (portfolioAccountID != null && !accounts.length)
        throw accountNotFound();
      const names = new Map(
        accounts.map((account) => [
          account.portfolioAccountID,
          account.portfolioAccountName,
        ])
      );
      const ofSecurity = (rows) =>
        ofAccount(rows, portfolioAccountID)
          .filter((row) => row.securityID === securityID && names.has(row.portfolioAccountID))
          .map((row) => ({ ...row, account: names.get(row.portfolioAccountID) }));
      const held = ofSecurity(snapshot.holdings);
      const sold = ofSecurity(snapshot.soldHoldings);
      const history = await portfolio.holdingHistory(
        snapshot.date,
        portfolioAccountID ?? null
      );
      return {
        date: snapshot.date,
        pricesAt: snapshot.pricesAt,
        security: {
          securityID,
          symbol: security.securitySymbol,
          name: security.securityName,
          currency: security.securityCurrency,
        },
        total: held.length || sold.length ? holdingTotals(held, sold) : null,
        byAccount: held,
        sold,
        // The last day of each month it was held
        history: monthEnds(
          history.filter((point) => `value${securityID}` in point)
        ).map((point) => ({
            date: point.date,
            value: point[`value${securityID}`],
            cost: point[`cost${securityID}`],
          })),
      };
    },
  },
  {
    name: "list_portfolio_activity",
    description:
      "The Portfolio's activity log, newest first: buys, sells, deposits, " +
      "withdrawals, dividends and splits. All filters are optional and " +
      "combine with AND. amount is signed CAD (buys and withdrawals " +
      "negative; a split has none); shares, price, fee and fillAmount are in " +
      "the security's currency; usdCadRate is a USD trade's rate; a split has " +
      "splitNew new shares for splitOld old. A row with fromBudget comes from the account's " +
      "funding envelope: its activityID is null and it can't be changed " +
      "here, only as the budget transaction transactionID. Returns rows (at " +
      "most limit) and matched (how many matched in all).",
    input: z.object({
      portfolioAccountID: rowID("portfolioAccountID").optional(),
      securityID: rowID("securityID").optional(),
      type: z.enum(ACTIVITY_TYPES).optional(),
      from: isoDate("from").optional().describe("First day to include."),
      to: isoDate("to").optional().describe("Last day to include."),
      limit,
    }),
    readOnly: true,
    run: async ({ portfolioAccountID, securityID, type, from, to, limit: most = 50 }) => {
      const [accounts, activities] = await Promise.all([
        portfolio.readAccounts(),
        portfolio.readActivities(portfolioAccountID ?? null),
      ]);
      const names = new Map(
        accounts.map((account) => [
          account.portfolioAccountID,
          account.portfolioAccountName,
        ])
      );
      if (portfolioAccountID != null && !names.has(portfolioAccountID))
        throw accountNotFound();
      // A deleted account keeps its activities, but they aren't shown
      const matched = activities
        .filter(
          (row) =>
            names.has(row.portfolioAccountID) &&
            (securityID == null || row.securityID === securityID) &&
            (!type || row.activityType === type) &&
            (!from || row.activityDate >= from) &&
            (!to || row.activityDate <= to)
        )
        .reverse();
      return {
        rows: matched.slice(0, most).map(activityRow(names)),
        matched: matched.length,
      };
    },
  },
  {
    name: "portfolio_value_history",
    description:
      "The accounts' value in CAD over time, from saved prices, at most five " +
      "years back: by month end (the last point may be mid-month), or by day " +
      `with interval "day" (at most ${MAX_POINTS} points, so narrow the dates). ` +
      "Each point has date, total and values per account name. " +
      INCOMPLETE +
      "Deposits count as growth here, so a rise isn't all gain.",
    input: z.object({
      from: isoDate("from").optional().describe("First day to include."),
      to: isoDate("to").optional().describe("Last day (default today)."),
      portfolioAccountID: rowID("portfolioAccountID").optional(),
      interval: z.enum(["month", "day"]).optional(),
    }),
    readOnly: true,
    run: async ({ from, to, portfolioAccountID, interval = "month" }, ctx) => {
      const { accounts, history } = await portfolio.snapshot(to ?? ctx.today);
      const shown = ofAccount(accounts, portfolioAccountID);
      if (portfolioAccountID != null && !shown.length) throw accountNotFound();
      const inRange = history.filter((point) => !from || point.date >= from);
      const points = interval === "day" ? inRange : monthEnds(inRange);
      if (points.length > MAX_POINTS)
        throw new ApiError(
          400,
          `That is ${points.length} points. Narrow the dates or use months.`
        );
      return { points: points.map(valuePoint(shown)) };
    },
  },
  {
    name: "list_securities",
    description:
      "The saved securities with their IDs: symbol, name, currency (CAD or " +
      "USD) and type. A trade needs a saved security's securityID; one that " +
      "isn't saved yet is found with search_securities and saved with " +
      "add_security.",
    input: z.object({}),
    readOnly: true,
    run: async () =>
      (await portfolio.readSecurities()).map((security) => ({
        securityID: security.securityID,
        symbol: security.securitySymbol,
        name: security.securityName,
        currency: security.securityCurrency,
        type: security.securityType,
      })),
  },
  {
    name: "search_securities",
    description:
      "Searches Yahoo Finance for stocks, ETFs and mutual funds quoted in CAD " +
      "or USD. query is a ticker (VFV.TO, AAPL) or part of a name " +
      "(vanguard, s&p 500). Canadian listings end in .TO. Returns " +
      "securitySymbol, securityName, securityCurrency and securityType, which " +
      "add_security takes.",
    input: z.object({ query: z.string().min(1).max(50) }),
    readOnly: true,
    run: async ({ query }) => {
      try {
        return await search(query);
      } catch (error) {
        if (error instanceof ApiError) throw error;
        throw new ApiError(
          503,
          "Price search is unavailable. Ask for the symbol, name and currency, then use add_security."
        );
      }
    },
  },
  {
    name: "preview_funding_envelope",
    description:
      "What linking an envelope to an investment account as its funding " +
      "envelope would do, before link_funding_envelope: its transactions " +
      "(count, firstDate, lastDate, totalIn to the account, totalOut of it) " +
      "and the deposits and withdrawals already typed in the account " +
      "(typedDeposits, typedDepositTotal, typedWithdrawals, " +
      "typedWithdrawalTotal), which would count twice if they are also in " +
      "the envelope. Tell the user about those.",
    input: z.object({
      portfolioAccountID: rowID("portfolioAccountID"),
      categoryID: rowID("categoryID").describe("An envelope's ID."),
    }),
    readOnly: true,
    run: ({ portfolioAccountID, categoryID }) =>
      portfolioFunding.previewFunding(portfolioAccountID, categoryID),
  },
  {
    name: "preview_net_worth_link",
    description:
      "What linking an investment account to a Net Worth asset would do, " +
      "before link_net_worth_item: entries are the item's hand-entered " +
      "balances that the link would permanently replace with the account's " +
      "month-end values. Show them to the user. token is what " +
      "link_net_worth_item needs; it stops working when the entries change.",
    input: z.object({
      portfolioAccountID: rowID("portfolioAccountID"),
      netWorthCatID: rowID("netWorthCatID").describe(
        "An asset from list_net_worth_items."
      ),
    }),
    readOnly: true,
    run: async ({ portfolioAccountID, netWorthCatID }, ctx) =>
      netWorthLink.previewLink(
        portfolioAccountID,
        netWorthCatID,
        localToday(ctx.today)
      ),
  },
];
