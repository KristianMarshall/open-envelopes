// Assistant tools for suggested transactions: the list, which the chat panel
// works out with the Transactions page's own code
// (eb-frontend/src/Assistant/suggestedTransactions.js), and leaving some out or
// taking that back, which need approval. Adding one is create_transactions.
// The last two are `chatOnly`: they need the keys that only the list gives.
const { suggestions } = require("../../db/queries");
const { z, isoDate, summary, assertDeleted } = require("./schemas");

const suggestionKey = z
  .string()
  .min(1)
  .max(300)
  .describe("Copied exactly from list_suggested_transactions.");
const dateOrNever = isoDate("date")
  .nullable()
  .describe("The suggestion's date, or null for never suggesting it.");

module.exports = [
  {
    name: "list_suggested_transactions",
    description:
      "The bills, subscriptions and pay the app expects next, worked out from " +
      "what comes back regularly in past transactions: the ones with a ✨ in " +
      "the Upcoming line on Transactions. A suggestion is not a transaction: " +
      "it is in no balance or total until it is added. Each has its name, " +
      "reason (how often it comes), amountVaries (the amount is only the " +
      "latest one), envelope, account and transaction. To add some, send " +
      "their transaction as it is (with the user's amount or date if they " +
      "gave one) to create_transactions, all in one call. daysAhead is how " +
      "far ahead the household lets it look (0: suggestions are off); the " +
      "user changes it in Settings > Display and updates. skipped is what " +
      "they said no to: one date, or never (date null). Bills already added " +
      "ahead aren't here: find_transactions has them, pending.",
    input: z.object({}),
    readOnly: true,
    browser: true,
  },
  {
    name: "skip_suggested_transactions",
    description:
      "Leaves suggested transactions out for the whole household: each for " +
      "its date only (the next one still comes), or for good with date null. " +
      "Use null only when the user says never. Take suggestionKey, name and " +
      "date from list_suggested_transactions. It changes no transaction.",
    input: z.object({
      summary,
      suggestions: z
        .array(
          z.object({
            suggestionKey,
            name: z.string().max(255),
            date: dateOrNever,
          })
        )
        .min(1)
        .max(50),
    }),
    readOnly: false,
    chatOnly: true,
    run: async (args, ctx) => {
      await suggestions.addRefusals(
        args.suggestions.map(({ suggestionKey, name, date }) =>
          suggestions.refusalFromBody({
            suggestionKey,
            suggestionName: name,
            suggestionDate: date,
          })
        ),
        ctx.sourceID
      );
      return { skipped: args.suggestions.length };
    },
  },
  {
    name: "restore_suggested_transactions",
    description:
      "Takes back what skip_suggested_transactions or the user left out, so " +
      "it is suggested again. Take suggestionKey and date (null for never) " +
      "from skipped in list_suggested_transactions.",
    input: z.object({
      summary,
      suggestions: z
        .array(z.object({ suggestionKey, date: dateOrNever }))
        .min(1)
        .max(50),
    }),
    readOnly: false,
    chatOnly: true,
    run: async (args, ctx) => {
      const result = await suggestions.deleteRefusals(
        args.suggestions.map(({ suggestionKey, date }) =>
          suggestions.refusalToDelete({ suggestionKey, suggestionDate: date })
        ),
        ctx.sourceID
      );
      assertDeleted(result, "Skipped suggestion");
      return { restored: args.suggestions.length };
    },
  },
];
