// Assistant tools for transactions: a filtered list and a summary (read-only),
// and adding, changing and deleting them (they need approval).
const ApiError = require("../../utils/ApiError");
const { transactionTable, transactionImport } = require("../../db/queries");
const { z, isoDate, rowID, limit, summary, assertDeleted } = require("./schemas");
const { recorded } = require("./recorded");

const AMOUNTS =
  "Amounts are dollars: money coming in is positive, money spent is negative " +
  "(an expense of $12.50 is -12.50). ";

// Most lines of a statement at once, as the import takes
const { MAX_ROWS } = transactionImport;

const filters = {
  from: isoDate("from").optional().describe("First day to include, yyyy-MM-dd."),
  to: isoDate("to").optional().describe("Last day to include, yyyy-MM-dd."),
  accountID: rowID("accountID").optional(),
  categoryID: rowID("categoryID").optional().describe("An envelope's ID."),
  vendorID: rowID("vendorID").optional(),
};

const OLDER =
  "A transaction from before the day an account's starting balance was " +
  "entered is already in that balance, so the starting balance is corrected " +
  "the other way and the account's balance stays the same (corrections says " +
  "by how much). ";

// The tool's friendly argument names as the table's columns (undefined is
// dropped by transactionFromBody; null clears a value)
const toBody = (args) => ({
  transactionID: args.transactionID,
  transactionDate: args.date,
  transactionAmt: args.amount,
  accountID: args.accountID,
  categoryID: args.categoryID,
  vendorID: args.vendorID,
  transactionMemo: args.memo,
  // 1 or 0, as the pages' rows have it: the change reaches open tables as sent
  transactionPending: args.pending === undefined ? undefined : Number(args.pending),
});

module.exports = [
  {
    name: "find_transactions",
    description:
      "Finds transactions, newest first. " +
      AMOUNTS +
      "All filters are optional and combine with AND. text matches the memo " +
      "or the vendor name. minAmount and maxAmount compare the signed amount " +
      "(maxAmount -100 finds spending of $100 or more). Returns rows (at " +
      "most limit) plus matched (how many transactions matched in all) and " +
      "total (their signed sum), so when matched is larger than the rows " +
      "returned you only saw part of them. Includes account transfers and " +
      "opening balances; use spending_summary for totals of spending.",
    input: z.object({
      ...filters,
      text: z.string().max(100).optional(),
      minAmount: z.number().optional(),
      maxAmount: z.number().optional(),
      limit,
    }),
    readOnly: true,
    run: (args) => transactionTable.findTransactions(args),
  },
  {
    name: "spending_summary",
    description:
      "Totals and counts of transactions, grouped by envelope, vendor, " +
      "account or month, optionally within a date range, account, envelope " +
      "or vendor. " +
      AMOUNTS +
      "So a total of -450.00 means $450 spent and a positive total is income " +
      "(income is in the Available to Budget envelope). Account transfers " +
      "and accounts' opening balances are left out. Sorted most spent first; " +
      "by month, oldest first. Each group has id (not for months), name, " +
      "total and count.",
    input: z.object({
      ...filters,
      groupBy: z.enum(["envelope", "vendor", "account", "month"]),
    }),
    readOnly: true,
    run: (args) => transactionTable.summarizeTransactions(args),
  },
  {
    name: "create_transaction",
    description:
      "Adds a transaction. " +
      AMOUNTS +
      "accountID, categoryID (the envelope) and vendorID come from " +
      "list_accounts, list_envelopes and list_vendors; a vendor that doesn't " +
      "exist yet is added first with create_vendor. Income goes in " +
      "'Available to Budget' (ID 1). " +
      OLDER +
      "Returns the new transactionID.",
    input: z.object({
      summary,
      date: isoDate("date"),
      amount: z.number(),
      accountID: rowID("accountID"),
      categoryID: rowID("categoryID").describe("An envelope's ID."),
      vendorID: rowID("vendorID").optional(),
      memo: z.string().max(255).optional(),
      pending: z.boolean().optional(),
    }),
    readOnly: false,
    run: recorded(
      "transaction",
      "create",
      (_args, result) => result.transactionID,
      async (args, ctx) => {
        const result = await transactionTable.createTransaction(
          transactionTable.transactionFromBody(toBody(args), true),
          ctx.sourceID
        );
        return {
          transactionID: result.insertId,
          ...(result.corrections.length && { corrections: result.corrections }),
        };
      }
    ),
  },
  {
    name: "create_transactions",
    description:
      "Adds up to 100 transactions at once, all or nothing, as one change " +
      "the user approves and can undo in one step (for a bank statement use " +
      "import_transactions; create_transaction is for a single one). " +
      AMOUNTS +
      "Each row has date, amount, accountID, categoryID (the envelope, from " +
      "list_envelopes) and optionally vendorName (matched to an existing " +
      "vendor ignoring case, otherwise a new vendor is created), memo and " +
      "pending. Income goes in 'Available to Budget' (ID 1). " +
      OLDER +
      "Returns " +
      "transactionIDs (in the order sent) and newVendors (the vendor names " +
      "created).",
    input: z.object({
      summary,
      transactions: z
        .array(
          z.object({
            date: isoDate("date"),
            amount: z.number(),
            accountID: rowID("accountID"),
            categoryID: rowID("categoryID").describe("An envelope's ID."),
            vendorName: z.string().max(255).optional(),
            memo: z.string().max(255).optional(),
            pending: z.boolean().optional(),
          })
        )
        .min(1)
        .max(100),
    }),
    readOnly: false,
    run: recorded(
      "transaction",
      "create",
      (_args, result) => result.transactionIDs,
      ({ transactions }, ctx) =>
        transactionTable.createTransactions(
          transactions.map((row) => ({
            ...toBody(row),
            vendorName: row.vendorName,
          })),
          ctx.sourceID
        )
    ),
  },
  {
    name: "check_statement",
    description:
      "Compares a bank statement's lines with what an account already has, " +
      "changing nothing. Call it before import_transactions. " +
      AMOUNTS +
      "transactions are the lines, in order. Returns alreadyThere (same amount and " +
      "day: leave these out) and maybe (same amount within 5 days: a purchase " +
      "often posts a few days later, so leave it out when it looks like the same " +
      "one, and ask the user when unsure), each with the line's position " +
      "(row, from 0) and the transaction it matches. When that one is " +
      "pending, the bank has it now: send its transactionID and the bank's " +
      "amount in import_transactions' posted.",
    input: z.object({
      accountID: rowID("accountID"),
      transactions: z
        .array(
          z.object({
            date: isoDate("date"),
            amount: z.number(),
            vendorName: z.string().max(255).optional(),
            memo: z.string().max(255).optional(),
          })
        )
        .min(1)
        .max(MAX_ROWS),
    }),
    readOnly: true,
    run: async ({ accountID, transactions }) => {
      const matches = await transactionImport.matchExisting(accountID, transactions);
      const found = matches
        .map((match, row) => match && { row, ...match })
        .filter(Boolean);
      const describe = ({ row, transaction }) => ({
        row,
        transactionID: transaction.transactionID,
        date: transaction.transactionDate,
        amount: transaction.transactionAmt,
        vendorName: transaction.vendorName,
        memo: transaction.transactionMemo,
        pending: Boolean(transaction.transactionPending),
      });
      return {
        alreadyThere: found.filter((match) => match.sameDay).map(describe),
        maybe: found.filter((match) => !match.sameDay).map(describe),
      };
    },
  },
  {
    name: "import_transactions",
    description:
      "Imports a bank statement's lines into one account, all or nothing, as " +
      "one change the user approves and can undo in one step. Call " +
      "check_statement first and leave out the lines the account already " +
      "has. A line with the same amount and day as an existing transaction " +
      "is refused unless it has notDuplicate: true, for when the user really " +
      "made the same purchase twice. " +
      AMOUNTS +
      "Each line has date, amount, categoryID (the envelope, from " +
      "list_envelopes) and optionally vendorName (matched to an existing " +
      "vendor ignoring case, otherwise a new vendor is created) and memo. " +
      "Income goes in 'Available to Budget' (ID 1). posted are pending " +
      "transactions the statement has, with the statement's amount: they take " +
      "it and stop being pending. Lines from " +
      "before the day the account's starting balance was entered don't change " +
      "its balance today, nor the envelopes'. Returns transactionIDs, " +
      "newVendors and postedIDs, the pending ones that changed.",
    input: z.object({
      summary,
      accountID: rowID("accountID"),
      transactions: z
        .array(
          z.object({
            date: isoDate("date"),
            amount: z.number(),
            categoryID: rowID("categoryID").describe("An envelope's ID."),
            vendorName: z.string().max(255).optional(),
            memo: z.string().max(255).optional(),
            notDuplicate: z.boolean().optional(),
          })
        )
        .min(1)
        .max(MAX_ROWS),
      posted: z
        .array(
          z.object({ transactionID: rowID("transactionID"), amount: z.number() })
        )
        .max(MAX_ROWS)
        .optional(),
    }),
    readOnly: false,
    run: async ({ accountID, transactions, posted = [] }, ctx) => {
      const matches = await transactionImport.matchExisting(accountID, transactions);
      const doubles = transactions.filter(
        (row, index) => matches[index]?.sameDay && !row.notDuplicate
      );
      if (doubles.length > 0)
        throw new ApiError(
          400,
          `Nothing was imported: the account already has ${doubles
            .map((row) => `${row.amount} on ${row.date}`)
            .join(", ")}. Leave these out, or mark them notDuplicate.`
        );
      const body = {
        accountID,
        posted: posted.map(({ transactionID, amount }) => ({
          transactionID,
          transactionAmt: amount,
        })),
      };
      const result = await transactionImport.importTransactions(
        transactionImport.importFromBody({
          ...body,
          rows: transactions.map(({ notDuplicate: _notDuplicate, ...row }) => ({
            ...toBody(row),
            vendorName: row.vendorName,
          })),
        }),
        ctx.sourceID
      );
      return {
        transactionIDs: result.transactions.map((row) => row.transactionID),
        newVendors: result.newVendors,
        postedIDs: result.posted.map((row) => row.transactionID),
        // The Transactions page's own import step (its undo takes back the
        // transfers and the pending marks too), so not through `recorded`
        change: { table: "transaction", kind: "import", body, result },
      };
    },
  },
  {
    name: "update_transaction",
    description:
      "Changes a transaction. Send only what changes; vendorID or memo " +
      "set to null clears it. " +
      AMOUNTS +
      "transactionID comes from find_transactions.",
    input: z.object({
      summary,
      transactionID: rowID("transactionID"),
      date: isoDate("date").optional(),
      amount: z.number().optional(),
      accountID: rowID("accountID").optional(),
      categoryID: rowID("categoryID").optional().describe("An envelope's ID."),
      vendorID: rowID("vendorID").nullable().optional(),
      memo: z.string().max(255).nullable().optional(),
      pending: z.boolean().optional(),
    }),
    readOnly: false,
    run: recorded(
      "transaction",
      "update",
      (args) => args.transactionID,
      async (args, ctx) => {
        await transactionTable.updateTransaction(
          transactionTable.transactionFromBody(toBody(args), false),
          ctx.sourceID
        );
        return { transactionID: args.transactionID };
      }
    ),
  },
  {
    name: "delete_transaction",
    description:
      "Deletes a transaction. transactionID comes from find_transactions.",
    input: z.object({ summary, transactionID: rowID("transactionID") }),
    readOnly: false,
    destructive: true,
    run: recorded(
      "transaction",
      "delete",
      (args) => args.transactionID,
      async ({ transactionID }, ctx) =>
        assertDeleted(
          await transactionTable.deleteTransaction(transactionID, ctx.sourceID),
          "Transaction"
        )
    ),
  },
];
