// Assistant tools for envelopes (categories), their groups and the budget
// pages built on them (the Dashboard month, the Got Paid preview): lookups,
// and changes that need approval.
const { DateTime } = require("luxon");
const {
  categoryTable,
  dashboard,
  catTransferTable,
  settings,
} = require("../../db/queries");
const ApiError = require("../../utils/ApiError");
const { budgetFromFormula } = require("../budgetFormula");
const { z, isoDate, rowID, summary } = require("./schemas");
const { recorded } = require("./recorded");

// How a formula is written, for the two tools that take one
const FORMULA =
  "Instead of categoryBudget, categoryBudgetFormula keeps a formula that can " +
  "be edited later: text starting with =, such as =12.99*1.13 or " +
  "=ROUND(INCOME()/50, 0). INCOME() is the monthly pay, PAYCHECK() one " +
  'paycheque, REF(COLUMN("categoryBudgetFormula"), ROW(12)) the budget of ' +
  'envelope 12 and REF(COLUMN("monthlyBudget"), ROW(12)) that budget as a ' +
  "monthly amount. The app works it out, and again when what it uses changes. " +
  "Say the formula in the summary, with the envelopes' names. ";

const formula = z.string().max(500).optional();

// The envelope's fields with the budget its formula works out to, if it has one
const withFormulaBudget = async (envelope) => {
  if (envelope.categoryBudgetFormula === undefined) return envelope;
  if (envelope.categoryBudget !== undefined)
    throw new ApiError(400, "Send categoryBudget or categoryBudgetFormula, not both.");
  return {
    ...envelope,
    categoryBudget: budgetFromFormula(
      envelope.categoryBudgetFormula,
      await categoryTable.getEnvelopes(),
      envelope.categoryID
    ),
  };
};

module.exports = [
  {
    name: "list_envelopes",
    description:
      "All envelopes with ID, group, budget, frequency, monthlyBudget " +
      "(budget as a monthly amount) and balance, all in dollars. " +
      "budgetFormula is there when the budget is worked out by a formula; " +
      "setting a plain categoryBudget replaces it. A positive " +
      "balance is money available to spend in that envelope. 'Available to " +
      "Budget' (ID 1) holds money not yet given to an envelope. Hidden " +
      "envelopes are flagged hidden: true. fundsInvestmentAccount names the " +
      "investment account an envelope funds, if any. ID 1 also has the pay's " +
      "payDate (a payday the others are counted from; null when not tracked) " +
      "and payBonus (see update_envelope).",
    input: z.object({}),
    readOnly: true,
    run: async () =>
      (await categoryTable.getEnvelopes()).map((envelope) => ({
        categoryID: envelope.categoryID,
        name: envelope.categoryName,
        ...(envelope.fundsInvestmentAccount && {
          fundsInvestmentAccount: envelope.fundsInvestmentAccount,
        }),
        group: envelope.catGroupName,
        hidden: Boolean(envelope.categoryHidden),
        budget: envelope.categoryBudget,
        ...(envelope.categoryBudgetFormula && {
          budgetFormula: envelope.categoryBudgetFormula,
        }),
        frequency: envelope.frequency ?? "Monthly",
        monthlyBudget: envelope.monthlyBudget,
        balance: envelope.balance,
        ...(envelope.categoryID === 1 && {
          payDate: envelope.payDate,
          payBonus: Boolean(envelope.payBonus),
        }),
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
      "button would make today (or on date, yyyy-MM-dd), from Available to Budget into each envelope " +
      "that is short of its monthly budget. Amounts are dollars moved.",
    input: z.object({ date: isoDate("date").optional() }),
    readOnly: true,
    run: async (args, ctx) => {
      const date = args.date ?? ctx.today;
      const [transfers, envelopes] = await Promise.all([
        catTransferTable.autoCatTransfer(date),
        categoryTable.getEnvelopes(),
      ]);
      const names = new Map(
        envelopes.map((envelope) => [envelope.categoryID, envelope.categoryName])
      );
      return {
        date,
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
  {
    name: "list_envelope_groups",
    description:
      "The envelope groups (the headings envelopes are listed under) with " +
      "their IDs. catGroupID is what create_envelope and update_envelope take.",
    input: z.object({}),
    readOnly: true,
    run: async () =>
      (await categoryTable.getCategoryGroups()).map(
        ({ catGroupID, catGroupName }) => ({ catGroupID, catGroupName })
      ),
  },
  {
    name: "list_frequencies",
    description:
      "The budget frequencies an envelope can have (weekly, monthly, ...) " +
      "with their IDs. timeOpID is what create_envelope and update_envelope " +
      "take; an envelope with none is budgeted monthly.",
    input: z.object({}),
    readOnly: true,
    run: async () =>
      (await settings.getTimeOptions()).map(({ timeOpID, timeOpName }) => ({
        timeOpID,
        timeOpName,
      })),
  },
  {
    name: "create_envelope",
    description:
      "Adds an envelope. categoryBudget is dollars per its frequency " +
      "(timeOpID from list_frequencies, none = monthly); catGroupID from " +
      "list_envelope_groups. " +
      FORMULA +
      "Returns the new categoryID.",
    input: z.object({
      summary,
      categoryName: z.string().max(255),
      categoryBudget: z.number().optional(),
      categoryBudgetFormula: formula,
      timeOpID: rowID("timeOpID").optional(),
      catGroupID: rowID("catGroupID"),
      categoryHidden: z.boolean().optional(),
    }),
    readOnly: false,
    run: recorded(
      "category",
      "create",
      (_args, result) => result.categoryID,
      async (envelope, ctx) => {
        const result = await categoryTable.createCategory(
          categoryTable.categoryFromBody(await withFormulaBudget(envelope), true),
          ctx.sourceID
        );
        return { categoryID: result.insertId };
      }
    ),
  },
  {
    name: "update_envelope",
    description:
      "Changes an envelope: rename it, hide it, set its budget (dollars per " +
      "its frequency), frequency or group. The pay is Available to Budget's " +
      "(ID 1) budget and frequency: set its categoryBudget (the average " +
      "paycheque, dollars), timeOpID (how often you are paid), payDate (any " +
      "one payday; for semi-monthly pay a 1st for the 1st and 15th, or a " +
      "month's last day for the 15th and last day) and payBonus (for " +
      "bi-weekly or weekly pay: true leaves a month's third or fifth " +
      "paycheque out of the monthly income as a bonus, false counts it in as " +
      "a yearly average). Send only what changes; " +
      "categoryBudget or timeOpID set to null clears it. " +
      FORMULA +
      "categoryID comes from list_envelopes. This doesn't move money; use " +
      "create_envelope_transfer.",
    input: z.object({
      summary,
      categoryID: rowID("categoryID"),
      categoryName: z.string().max(255).optional(),
      categoryBudget: z.number().nullable().optional(),
      categoryBudgetFormula: formula,
      timeOpID: rowID("timeOpID").nullable().optional(),
      catGroupID: rowID("catGroupID").optional(),
      categoryHidden: z.boolean().optional(),
      payDate: isoDate("payDate").nullable().optional(),
      payBonus: z.boolean().optional(),
    }),
    readOnly: false,
    run: recorded(
      "category",
      "update",
      (args) => args.categoryID,
      async (envelope, ctx) => {
        await categoryTable.updateCategory(
          categoryTable.categoryFromBody(await withFormulaBudget(envelope), false),
          ctx.sourceID
        );
        return { categoryID: envelope.categoryID };
      }
    ),
  },
  {
    name: "delete_envelope",
    description:
      "Deletes an envelope. One with money in it is refused unless " +
      "moveBalance is true, which first moves its balance to Available to " +
      "Budget. categoryID comes from list_envelopes.",
    input: z.object({
      summary,
      categoryID: rowID("categoryID"),
      moveBalance: z.boolean().optional(),
    }),
    readOnly: false,
    destructive: true,
    run: recorded(
      "category",
      "delete",
      (args) => args.categoryID,
      async ({ categoryID, moveBalance }, ctx) => {
        const { transferID } = await categoryTable.deleteCategory(
          { id: categoryID, moveBalance, today: ctx.today },
          ctx.sourceID
        );
        return { deleted: true, transferID };
      }
    ),
  },
  {
    name: "create_envelope_group",
    description: "Adds an envelope group. Returns the new catGroupID.",
    input: z.object({ summary, catGroupName: z.string().max(255) }),
    readOnly: false,
    run: recorded(
      "catGroup",
      "create",
      (_args, result) => result.catGroupID,
      async (group, ctx) => {
        const result = await categoryTable.createCategoryGroup(
          categoryTable.categoryGroupFromBody(group, true),
          ctx.sourceID
        );
        return { catGroupID: result.insertId };
      }
    ),
  },
  {
    name: "rename_envelope_group",
    description:
      "Renames an envelope group. catGroupID comes from list_envelope_groups.",
    input: z.object({
      summary,
      catGroupID: rowID("catGroupID"),
      catGroupName: z.string().max(255),
    }),
    readOnly: false,
    run: recorded(
      "catGroup",
      "update",
      (args) => args.catGroupID,
      async (group, ctx) => {
        await categoryTable.updateCategoryGroup(
          categoryTable.categoryGroupFromBody(group, false),
          ctx.sourceID
        );
        return { catGroupID: group.catGroupID };
      }
    ),
  },
  {
    name: "delete_envelope_group",
    description:
      "Deletes an envelope group. Only an empty one: move or delete its " +
      "envelopes first (update_envelope with another catGroupID). " +
      "catGroupID comes from list_envelope_groups.",
    input: z.object({ summary, catGroupID: rowID("catGroupID") }),
    readOnly: false,
    destructive: true,
    run: recorded(
      "catGroup",
      "delete",
      (args) => args.catGroupID,
      async ({ catGroupID }, ctx) => {
        await categoryTable.deleteCategoryGroup(catGroupID, ctx.sourceID);
        return { deleted: true };
      }
    ),
  },
];
