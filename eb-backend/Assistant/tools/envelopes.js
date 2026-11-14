// Read-only assistant tools for envelopes (categories) and the budget pages
// built on them: the Dashboard month and the Got Paid preview.
const { DateTime } = require("luxon");
const {
  categoryTable,
  dashboard,
  catTransferTable,
} = require("../../db/queries");
const { z, isoDate } = require("./schemas");

module.exports = [
  {
    name: "list_envelopes",
    description:
      "All envelopes with ID, group, budget, frequency, monthlyBudget " +
      "(budget as a monthly amount) and balance, all in dollars. A positive " +
      "balance is money available to spend in that envelope. 'Available to " +
      "Budget' (ID 1) holds money not yet given to an envelope. Hidden " +
      "envelopes are flagged hidden: true.",
    input: z.object({}),
    readOnly: true,
    run: async () =>
      (await categoryTable.getEnvelopes()).map((envelope) => ({
        categoryID: envelope.categoryID,
        name: envelope.categoryName,
        group: envelope.catGroupName,
        hidden: Boolean(envelope.categoryHidden),
        budget: envelope.categoryBudget,
        frequency: envelope.frequency ?? "Monthly",
        monthlyBudget: envelope.monthlyBudget,
        balance: envelope.balance,
      })),
  },
  {
    name: "budget_month",
    description:
      "The Dashboard for the month containing `date` (yyyy-MM-dd): for each " +
      "visible envelope its group, balance at the month's end, activity " +
      "(transactions in the month; spending is negative), budgeted (net " +
      "money moved in by envelope transfers in the month) and monthly " +
      "budget, all in dollars.",
    input: z.object({ date: isoDate("date") }),
    readOnly: true,
    run: async ({ date }) => {
      const [[month], envelopes, groups] = await dashboard.getDashboard(
        DateTime.fromISO(date)
      );
      const groupNames = new Map(
        groups.map((group) => [group.catGroupID, group.catGroupName])
      );
      return {
        from: month["Start Date"],
        to: month["End Date"],
        envelopes: envelopes.map((row) => ({
          categoryID: row.categoryID,
          name: row.Envelope,
          group: groupNames.get(row.catGroupID) ?? null,
          balance: row.Balance ?? 0,
          activity: row.Activity ?? 0,
          budgeted: row["Total Budgeted"] ?? 0,
          monthlyBudget:
            Math.round(
              ((row.categoryBudget ?? 0) * (row.timeOpLength ?? 12) * 100) / 12
            ) / 100,
        })),
      };
    },
  },
  {
    name: "got_paid_preview",
    description:
      "PREVIEW ONLY, changes nothing: the envelope transfers the Got Paid " +
      "button would make today, from Available to Budget into each envelope " +
      "that is short of its monthly budget. Amounts are dollars moved.",
    input: z.object({}),
    readOnly: true,
    run: async (_args, ctx) => {
      const [transfers, envelopes] = await Promise.all([
        catTransferTable.autoCatTransfer(ctx.today),
        categoryTable.getEnvelopes(),
      ]);
      const names = new Map(
        envelopes.map((envelope) => [envelope.categoryID, envelope.categoryName])
      );
      return {
        date: ctx.today,
        total:
          transfers.reduce((sum, t) => sum + Math.round(t.catTranAmt * 100), 0) /
          100,
        transfers: transfers.map((transfer) => ({
          toEnvelope: names.get(transfer.toCategoryID),
          amount: transfer.catTranAmt,
        })),
      };
    },
  },
];
