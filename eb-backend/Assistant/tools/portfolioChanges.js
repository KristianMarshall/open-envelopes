// Assistant tools that change the Portfolio; each one waits for the user's
// approval and calls the same query function as the route. Activities and
// investment accounts are recorded for undo. Securities, prices and the two
// links aren't, as on the page. The reads are in portfolio.js.
const ApiError = require("../../utils/ApiError");
const { localToday } = require("../../utils/common");
const portfolio = require("../../db/queries/Portfolio.queries");
const netWorthLink = require("../../db/queries/PortfolioNetWorth.queries");
// As a module, so a unit test can replace refreshPrices
const prices = require("../../db/queries/PortfolioPrices.queries");
const { portfolioFunding } = require("../../db/queries");
const { z, isoDate, rowID, summary } = require("./schemas");
const { recorded } = require("./recorded");

const ACTIVITY_TYPES = [
  "buy",
  "sell",
  "deposit",
  "withdrawal",
  "dividend",
  "split",
];

const AMOUNTS =
  "A buy or sell needs securityID (list_securities), shares and price in the " +
  "security's currency, and optionally fee. Leave amount out and it is worked " +
  "out in CAD, at the day's USD/CAD close for a USD security. Send amount " +
  "(the CAD figure from the broker) only when it is known: it then decides " +
  "the rate of a USD trade or the fee of a CAD one, even if those are sent " +
  "too. A deposit, withdrawal or dividend needs amount; a dividend also " +
  "needs securityID. The sign of amount follows the type, so send it " +
  "positive. fillTime is an ISO time with UTC offset on the activity's date " +
  "(2026-11-04T11:07-05:00); fillAmount is the broker's total for the shares " +
  "in the security's currency; settlementDate is when the cash is booked, if " +
  "later. A stock split is a split: securityID, splitNew and splitOld (2 " +
  "and 1 for a 2-for-1, 1 and 10 for a 1-for-10 reverse split), dated on " +
  "the first day the shares trade split, and no amount; the shares change " +
  "and the cost doesn't. Cash paid for a fraction of a share is a separate " +
  "sell. ";

// The tool's argument names as the table's columns (undefined is dropped by
// pickColumns; null clears a value)
const activityBody = (row) => ({
  portfolioAccountID: row.portfolioAccountID,
  activityDate: row.date,
  activityType: row.type,
  securityID: row.securityID,
  activityQuantity: row.shares,
  activityPrice: row.price,
  activitySplitNew: row.splitNew,
  activitySplitOld: row.splitOld,
  activityFee: row.fee,
  activityNativeAmount: row.fillAmount,
  activityFillTime: row.fillTime,
  activityAmount: row.amount,
  activityBookingDate: row.settlementDate,
  activityConversionRate: row.usdCadRate,
  activityConversionMemo: row.conversionMemo,
  activityMemo: row.memo,
});

const memo = z.string().max(255);
// One number of a split's ratio
const splitShares = z.number().int().min(1).max(10000);

const newActivity = z.object({
  portfolioAccountID: rowID("portfolioAccountID"),
  date: isoDate("date"),
  type: z.enum(ACTIVITY_TYPES),
  securityID: rowID("securityID").optional(),
  shares: z.number().positive().optional(),
  price: z.number().positive().optional(),
  splitNew: splitShares.optional(),
  splitOld: splitShares.optional(),
  fee: z.number().min(0).optional(),
  amount: z.number().optional(),
  fillAmount: z.number().positive().optional(),
  fillTime: z.string().max(40).optional(),
  settlementDate: isoDate("settlementDate").optional(),
  usdCadRate: z.number().positive().optional(),
  conversionMemo: memo.optional(),
  memo: memo.optional(),
});

/**
 * Runs a change, then brings the linked Net Worth entries up to date. Today
 * is checked first, so a wrong one changes nothing. `change` gets
 * `(args, ctx, today)`.
 */
const thenSyncNetWorth = (change) => async (args, ctx) => {
  const today = localToday(ctx.today);
  const result = await change(args, ctx, today);
  // The change is saved: reporting a failure now would invite a retry, and a
  // duplicate trade. The next sync catches up.
  try {
    await netWorthLink.syncLinked(today, ctx.sourceID);
  } catch (error) {
    console.error("Net Worth sync after a Portfolio change failed:", error);
  }
  return result;
};

module.exports = [
  {
    name: "create_portfolio_activities",
    description:
      "Adds 1 to 100 Portfolio activities (buys, sells, deposits, " +
      "withdrawals, dividends, splits), all or nothing, as one change the " +
      "user approves and can undo in one step. Use it for a single trade and " +
      "for a pasted or attached broker statement. " +
      AMOUNTS +
      "Rows may come in any order, since the share count is checked once all " +
      "are in. On one day a split counts first, then buys before sales " +
      "unless fillTime says otherwise. Returns activityIDs in the order sent.",
    input: z.object({
      summary,
      activities: z.array(newActivity).min(1).max(100),
    }),
    readOnly: false,
    run: recorded(
      "portfolioActivity",
      "create",
      (_args, result) => result.activityIDs,
      thenSyncNetWorth(async ({ activities }, ctx) => ({
        activityIDs: await portfolio.createActivities(
          activities.map(activityBody),
          ctx.sourceID
        ),
      }))
    ),
  },
  {
    name: "update_portfolio_activity",
    description:
      "Changes a Portfolio activity. Send only what changes; null clears fee, " +
      "amount, fillAmount, fillTime, settlementDate, usdCadRate or a memo " +
      "(a cleared amount is worked out again). " +
      AMOUNTS +
      "activityID comes from list_portfolio_activity; a row with fromBudget " +
      "has none and is changed with update_transaction.",
    input: z.object({
      summary,
      activityID: rowID("activityID"),
      portfolioAccountID: rowID("portfolioAccountID").optional(),
      date: isoDate("date").optional(),
      type: z.enum(ACTIVITY_TYPES).optional(),
      securityID: rowID("securityID").optional(),
      shares: z.number().positive().optional(),
      price: z.number().positive().optional(),
      splitNew: splitShares.optional(),
      splitOld: splitShares.optional(),
      fee: z.number().min(0).nullable().optional(),
      amount: z.number().nullable().optional(),
      fillAmount: z.number().positive().nullable().optional(),
      fillTime: z.string().max(40).nullable().optional(),
      settlementDate: isoDate("settlementDate").nullable().optional(),
      usdCadRate: z.number().positive().nullable().optional(),
      conversionMemo: memo.nullable().optional(),
      memo: memo.nullable().optional(),
    }),
    readOnly: false,
    run: recorded(
      "portfolioActivity",
      "update",
      (args) => args.activityID,
      thenSyncNetWorth(async (args, ctx) => {
        await portfolio.saveActivity(
          { ...activityBody(args), activityID: args.activityID },
          ctx.sourceID,
          false
        );
        return { activityID: args.activityID };
      })
    ),
  },
  {
    name: "delete_portfolio_activities",
    description:
      "Deletes 1 to 100 Portfolio activities, all or nothing, as one step " +
      "the user can undo. Refused when a later sale would then sell more " +
      "shares than are held, or a later split have none to split, unless " +
      "that one is deleted too. activityIDs " +
      "come from list_portfolio_activity; a row with fromBudget has none and " +
      "is deleted with delete_transaction.",
    input: z.object({
      summary,
      activityIDs: z
        .array(rowID("activityID"))
        .min(1)
        .max(100)
        .refine(
          (ids) => new Set(ids).size === ids.length,
          "activityIDs must not repeat an ID."
        ),
    }),
    readOnly: false,
    destructive: true,
    run: recorded(
      "portfolioActivity",
      "delete",
      (args) => args.activityIDs,
      thenSyncNetWorth(async ({ activityIDs }, ctx) => {
        await portfolio.deleteActivities(activityIDs, ctx.sourceID);
        return { deleted: activityIDs.length };
      })
    ),
  },
  {
    name: "create_investment_account",
    description:
      "Adds an investment account (TFSA, RRSP, margin, ...) to the Portfolio. " +
      "startingBalance, in CAD, becomes a Deposit dated today. Returns the " +
      "new portfolioAccountID.",
    input: z.object({
      summary,
      portfolioAccountName: z.string().min(1).max(255),
      portfolioAccountHidden: z.boolean().optional(),
      startingBalance: z.number().min(0).optional(),
    }),
    readOnly: false,
    run: recorded(
      "portfolioAccount",
      "create",
      (_args, result) => result.portfolioAccountID,
      async (args, ctx) => {
        const today = args.startingBalance ? localToday(ctx.today) : undefined;
        const result = await portfolio.saveAccount(args, ctx.sourceID, true, today);
        return { portfolioAccountID: result.insertId };
      }
    ),
  },
  {
    name: "update_investment_account",
    description:
      "Renames an investment account, or hides or shows it. Send only what " +
      "changes. portfolioAccountID comes from get_portfolio.",
    input: z.object({
      summary,
      portfolioAccountID: rowID("portfolioAccountID"),
      portfolioAccountName: z.string().min(1).max(255).optional(),
      portfolioAccountHidden: z.boolean().optional(),
    }),
    readOnly: false,
    run: recorded(
      "portfolioAccount",
      "update",
      (args) => args.portfolioAccountID,
      async (args, ctx) => {
        await portfolio.saveAccount(args, ctx.sourceID, false);
        return { portfolioAccountID: args.portfolioAccountID };
      }
    ),
  },
  {
    name: "delete_investment_account",
    description:
      "Deletes an investment account. Its activities are kept but no longer " +
      "shown. Refused while it is linked to a Net Worth item or has a funding " +
      "envelope: unlink those first.",
    input: z.object({
      summary,
      portfolioAccountID: rowID("portfolioAccountID"),
    }),
    readOnly: false,
    destructive: true,
    run: recorded(
      "portfolioAccount",
      "delete",
      (args) => args.portfolioAccountID,
      async ({ portfolioAccountID }, ctx) => {
        await portfolio.deleteAccount({ portfolioAccountID }, ctx.sourceID);
        return { deleted: true };
      }
    ),
  },
  {
    name: "add_security",
    description:
      "Saves a security so a trade can use it, with the fields " +
      "search_securities returns. A symbol already saved returns that one. " +
      "Returns its securityID. Can't be undone.",
    input: z.object({
      summary,
      securitySymbol: z.string().min(1).max(20),
      securityName: z.string().min(1).max(255),
      securityCurrency: z.enum(["CAD", "USD"]),
      securityType: z.string().max(32).optional(),
    }),
    readOnly: false,
    run: async (security, ctx) => {
      const saved = await portfolio.saveSecurity(security, ctx.sourceID);
      return { securityID: saved.securityID };
    },
  },
  {
    name: "set_closing_price",
    description:
      "Sets a security's closing price on a date by hand, in its own " +
      "currency, for a day Yahoo has none or has wrong. A fetched price never " +
      "replaces it. Can't be undone.",
    input: z.object({
      summary,
      securityID: rowID("securityID"),
      date: isoDate("date"),
      price: z.number().positive(),
    }),
    readOnly: false,
    run: thenSyncNetWorth(async ({ securityID, date, price }, ctx) => {
      const securities = await portfolio.readSecurities();
      if (!securities.some((security) => security.securityID === securityID))
        throw new ApiError(400, "That security isn't saved. See list_securities.");
      return prices.saveManualPrice(securityID, date, price, ctx.sourceID);
    }),
  },
  {
    name: "refresh_portfolio_prices",
    description:
      "Fetches the newest closing prices and USD/CAD rates from Yahoo for " +
      "every security in use. A price set by hand is kept. Returns failed, " +
      "the symbols that couldn't be fetched.",
    input: z.object({ summary }),
    readOnly: false,
    // Over MCP a read-only token may call it: it only fetches public prices
    // and never replaces a manual close. Such a token doesn't force the
    // fetch, so repeated calls within the hour don't ask Yahoo again.
    mcpScope: "budget:read",
    run: thenSyncNetWorth((_args, ctx, today) =>
      prices.refreshPrices(today, !ctx.readOnly, ctx.sourceID)
    ),
  },
  {
    name: "link_funding_envelope",
    description:
      "Makes an envelope the funding envelope of an investment account: " +
      "every transaction in it then also counts as a deposit (money spent) " +
      "or withdrawal (money back) of the account. Call " +
      "preview_funding_envelope first and tell the user what it found. " +
      "Replaces the account's current funding envelope, if any. Can't be " +
      "undone, but unlink_funding_envelope reverses it.",
    input: z.object({
      summary,
      portfolioAccountID: rowID("portfolioAccountID"),
      categoryID: rowID("categoryID").describe("An envelope's ID."),
    }),
    readOnly: false,
    run: thenSyncNetWorth(({ portfolioAccountID, categoryID }, ctx) =>
      portfolioFunding.linkFunding(portfolioAccountID, categoryID, ctx.sourceID)
    ),
  },
  {
    name: "unlink_funding_envelope",
    description:
      "Removes an investment account's funding envelope. No transaction " +
      "changes, but the account loses that cash history.",
    input: z.object({
      summary,
      portfolioAccountID: rowID("portfolioAccountID"),
    }),
    readOnly: false,
    run: thenSyncNetWorth(({ portfolioAccountID }, ctx) =>
      portfolioFunding.unlinkFunding(portfolioAccountID, ctx.sourceID)
    ),
  },
  {
    name: "link_net_worth_item",
    description:
      "Links an investment account to a Net Worth asset: permanently replaces " +
      "the item's hand-entered balances that preview_net_worth_link listed " +
      "with the account's month-end values, which then stay up to date. " +
      "Needs the token of that preview, and say in the summary how many " +
      "entries are replaced. Can't be undone.",
    input: z.object({
      summary,
      portfolioAccountID: rowID("portfolioAccountID"),
      netWorthCatID: rowID("netWorthCatID"),
      token: z.string().min(1).max(128),
    }),
    readOnly: false,
    destructive: true,
    run: async ({ portfolioAccountID, netWorthCatID, token }, ctx) =>
      netWorthLink.link(
        portfolioAccountID,
        netWorthCatID,
        localToday(ctx.today),
        token,
        ctx.sourceID
      ),
  },
  {
    name: "unlink_net_worth_item",
    description:
      "Unlinks an investment account from its Net Worth item. The generated " +
      "entries stay as ordinary hand-entered ones.",
    input: z.object({
      summary,
      portfolioAccountID: rowID("portfolioAccountID"),
    }),
    readOnly: false,
    run: ({ portfolioAccountID }, ctx) =>
      netWorthLink.unlink(portfolioAccountID, ctx.sourceID),
  },
];
