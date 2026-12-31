// Assistant tools that run in the browser, not on the server (`browser: true`,
// no run()). The model's call reaches the chat panel, which does it on the
// open page (eb-frontend/src/Assistant/browserTools.js) and answers with the
// tool's output; ask_question's output is the user's own answer, whenever they
// give it. They only change what the user sees, so they never ask for
// approval, and MCP leaves them out (an outside agent has no page).
const { z } = require("zod");

const PAGES = [
  "dashboard",
  "transactions",
  "calendar",
  "envelope_transfer",
  "net_worth",
  "portfolio",
  "portfolio_activity",
  "spending",
  "account_reports",
  "settings",
];
// The getting-started checklist's step IDs (the frontend's tours.js; a test
// fails when the two lists differ), but for the assistant's own, which starts
// a new chat: whoever asks for a tour here has met it
const TOURS = [
  "accounts",
  "pay",
  "envelopes",
  "gotPaid",
  "transactions",
  "theme",
  "install",
  "netWorth",
  "portfolio",
  "invite",
  "updates",
];
const GRIDS = [
  "transactions",
  "envelope_transfers",
  "net_worth_entries",
  "portfolio_activity",
];
const AGGREGATIONS = ["sum", "avg", "min", "max", "size"];
const CHART_TYPES = ["column", "bar", "line", "area", "pie"];

const filterValue = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.array(z.string()),
  z.array(z.number()),
]);

module.exports = [
  {
    name: "open_page",
    description:
      "Opens one of the app's pages for the user (it is shown on their screen). " +
      "Use it before set_grid_view when the table you need is on another page. " +
      "portfolio shows the holdings; portfolio_activity the Portfolio's Activity tab; " +
      "calendar the bills paid and to come, by day, and what is short before payday.",
    input: z.object({ page: z.enum(PAGES) }),
    readOnly: true,
    browser: true,
  },
  {
    name: "start_tour",
    description:
      "Starts a guided tour on the user's screen: highlights where to click, page by page, " +
      "and the user steps through it. It needs no approval and the call answers as soon as the " +
      "tour starts. Tours: accounts (Settings > Accounts, add a bank account or card), pay " +
      "(set the pay on Budget Config), envelopes (Budget Config's envelopes and their budgets), " +
      "gotPaid (the Got Paid button), transactions (adding transactions), theme (choosing the app's " +
      "colours), install (installing the app), netWorth (adding net worth entries), portfolio (adding an investment account), " +
      "invite (inviting someone to the household), updates (automatic updates; only where " +
      "the install updates itself).",
    input: z.object({ tour: z.enum(TOURS) }),
    readOnly: true,
    browser: true,
  },
  {
    name: "set_grid_view",
    description:
      "Shows the user's data in the table on their screen the way they asked: " +
      "filters, sorting, grouping rows, totals (aggregation) and pivoting. Use it " +
      "instead of listing rows when the user wants to look through or slice their " +
      "own transactions, transfers, net worth entries or portfolio activity. Every call " +
      "describes the WHOLE view: anything you leave out is cleared, so repeat the " +
      "parts that should stay. The page must be open (open_page first); the result " +
      "lists the table's columns (field, header, type, filter operators). " +
      "Fields: transactions = transactionDate, transactionAmt, categoryID (Envelope), " +
      "accountID, vendorID, transactionMemo, transactionPending, and two hidden ones for " +
      "charts: month (yyyy-MM) and spent (money spent as a positive amount, 0 for money " +
      "coming in); envelope_transfers = " +
      "catTranDate, catTranAmt, fromCategoryID, toCategoryID, catTranMemo, catTranExtra; " +
      "net_worth_entries = netWorthDate, netWorthAmt, netWorthCatID (Item), netWorthMemo; " +
      "portfolio_activity = activityDate, portfolioAccountID (Account), activityType (Type: " +
      "Buy, Sell, Deposit, Withdrawal, Dividend), securityID (Symbol), activityQuantity " +
      "(Shares), activityPrice, activityFee, activityConversionRate (USD/CAD), activityAmount " +
      "(signed CAD), activityMemo; while the page shows one account the table stays on it, " +
      'so its filters can\'t use filterOperator "or". ' +
      "Envelope, account, vendor, item, type and symbol columns are chosen by NAME as the user sees " +
      'them (e.g. value "Groceries" with operator "is", or an array of names with ' +
      '"isAnyOf"); no IDs are needed. Dates are yyyy-MM-dd; amounts are signed ' +
      "numbers (spending is negative). Operators: text contains, equals, startsWith, " +
      "endsWith, isEmpty, isNotEmpty; numbers =, !=, >, >=, <, <=; dates is, not, " +
      "after, onOrAfter, before, onOrBefore; names is, not, isAnyOf; yes/no columns " +
      "is (true or false). " +
      "chart (transactions only) draws the table's data in a chart above it, which the " +
      "user can adjust by hand: the rows are grouped by its dimensions and its values " +
      "totalled (sum unless aggregation says otherwise), along the dimensions in order " +
      "unless sorting says otherwise; grouping is ignored. E.g. spending per envelope: " +
      'chart { type: "column", dimensions: ["categoryID"], values: ["spent"] }; per ' +
      'month: dimensions ["month"]. With more than about 15 categories, filter to the ' +
      "ones that matter. Prefer it to show_chart when the data is the user's " +
      "transactions; on a phone it is refused, and show_chart is the way.",
    input: z.object({
      grid: z.enum(GRIDS),
      filters: z
        .array(
          z.object({
            column: z.string().describe("A column's field."),
            operator: z.string(),
            value: filterValue
              .optional()
              .describe("Not needed for isEmpty and isNotEmpty."),
          }),
        )
        .max(10)
        .optional(),
      filterOperator: z
        .enum(["and", "or"])
        .optional()
        .describe("How the filters combine (default and)."),
      sorting: z
        .array(
          z.object({ column: z.string(), direction: z.enum(["asc", "desc"]) }),
        )
        .max(5)
        .optional(),
      grouping: z
        .array(z.string())
        .max(4)
        .optional()
        .describe("Columns to group the rows by, outermost first."),
      aggregation: z
        .record(z.string(), z.enum(AGGREGATIONS))
        .optional()
        .describe(
          'Column field -> total to show for it, e.g. { "transactionAmt": "sum" }.',
        ),
      pivoting: z
        .object({
          rows: z.array(z.string()),
          columns: z.array(
            z.object({ column: z.string(), direction: z.enum(["asc", "desc"]) }),
          ),
          values: z.array(
            z.object({ column: z.string(), function: z.enum(AGGREGATIONS) }),
          ),
        })
        .optional()
        .describe(
          "A pivot table (rows by columns, with totals); leave out for a plain table.",
        ),
      chart: z
        .object({
          type: z.enum(CHART_TYPES),
          dimensions: z
            .array(z.string())
            .min(1)
            .max(2)
            .describe("The categories: column fields (a pie takes one)."),
          values: z
            .array(z.string())
            .min(1)
            .max(5)
            .describe("Number column fields to draw, one series each."),
        })
        .optional()
        .describe("A chart above the transactions table; leave out for none."),
    }),
    readOnly: true,
    browser: true,
  },
  {
    name: "show_chart",
    description:
      "Draws a bar, line or pie chart in the chat from numbers you already have " +
      "(look them up with the read tools first, e.g. spending_summary). labels name " +
      "the categories or points; each series has one value per label. A pie chart " +
      "uses the first series only. Use it whenever an answer compares amounts " +
      "across categories or over time (spending per envelope or per month, net " +
      "worth over time) instead of listing the numbers, and keep the text beside " +
      "it short. To see or filter the user's own table, or chart their transactions " +
      "above it, use set_grid_view.",
    input: z
      .object({
        kind: z.enum(["bar", "line", "pie"]),
        title: z.string().max(100).optional(),
        labels: z.array(z.string().max(60)).min(1).max(60),
        series: z
          .array(
            z.object({
              name: z.string().max(60),
              values: z.array(z.number()).min(1).max(60),
            }),
          )
          .min(1)
          .max(6),
      })
      .refine(
        ({ labels, series }) =>
          series.every(({ values }) => values.length === labels.length),
        "Every series needs exactly one value per label.",
      ),
    readOnly: true,
    browser: true,
  },
  {
    name: "read_screen",
    description:
      "Reads what the user sees now: the page they're on and where the chat sits " +
      "and, on a page with a table (Transactions, Envelope Transfer, Net Worth, the " +
      "Portfolio's Activity tab), the table's filters, search, sorting, grouping and " +
      "totals, how many rows match, and the rows on screen as shown (at most 30, " +
      "group rows with their totals). Call it when the user refers to what's on " +
      'their screen ("this", "these", "what I\'m looking at") instead of guessing. ' +
      "Suggested transactions (✨) are left out: list_suggested_transactions has them. " +
      "On another page it says there is no table: look the figures up with the read tools.",
    input: z.object({}),
    readOnly: true,
    browser: true,
  },
  {
    name: "ask_question",
    description:
      "Asks the user one question on a card in the chat, with answers to tap, and waits " +
      "for theirs. The result's answers holds the labels they picked. They can also type " +
      "their own answer instead: then answers is empty and their next message is the " +
      "reply. Use it when you need their choice to go on and the likely answers are few. " +
      "For up to 4 questions that don't depend on each other's answers, call it once for each " +
      "in the same step: the user sees them one by one and you get all the answers together. " +
      "Call it with no other tool, at the end of your reply, and don't repeat the questions in your text. " +
      "Write the question and the answers in plain words, without Markdown.",
    input: z.object({
      question: z
        .string()
        .min(1)
        .max(300)
        .describe("One short question, understandable without your text."),
      options: z
        .array(
          z.object({
            label: z.string().min(1).max(60).describe("The answer, in a few words."),
            detail: z
              .string()
              .max(150)
              .optional()
              .describe("What picking it means, when the label doesn't say (one line)."),
            recommended: z
              .boolean()
              .optional()
              .describe("True on the one you'd pick, if any; put it first."),
          }),
        )
        .min(2)
        .max(6)
        .refine(
          (options) => new Set(options.map(({ label }) => label)).size === options.length,
          "Every option needs its own label.",
        )
        .describe(
          "2 to 4 different answers (up to 6 when several can be picked). Leave out " +
            '"Other": they can always type.',
        ),
      multiple: z
        .boolean()
        .optional()
        .describe("True when they may pick more than one (default false)."),
    }),
    readOnly: true,
    browser: true,
  },
];
