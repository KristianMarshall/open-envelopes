// What the Spending page shows, worked out from GET reports/spending: each
// envelope's total by vendor for each of the 12 months that end with the chosen
// one.
// Pure. Money is added up in cents, so decimals don't drift.
import { DateTime } from "luxon";
import { monthlyBudget } from "../../utils/common";

const AVAILABLE = 1; // Available to Budget: what goes into it is the income
const ACCOUNT_TRANSFER = 2;
const MONTHS = 12;

/** The time ranges, in the order of their buttons */
export const RANGES = {
  "1M": "1 month",
  "3M": "3 months",
  YTD: "Year so far",
  "12M": "12 months",
};
export const DEFAULT_RANGE = "1M";

/** How many months a range covers, up to and including `endDate`'s */
export const monthsInRange = (range, endDate) =>
  ({ "1M": 1, "3M": 3, YTD: DateTime.fromISO(endDate).month, "12M": 12 })[range];

/** "in December 2022", or "from October to December 2022" */
export function rangeInWords(months, endDate) {
  const end = DateTime.fromISO(endDate);
  const start = end.minus({ months: months - 1 });
  const last = end.toFormat("LLLL yyyy");
  if (months === 1) return `in ${last}`;
  return `from ${start.toFormat(start.year === end.year ? "LLLL" : "LLLL yyyy")} to ${last}`;
}

const toCents = (amount) => Math.round(amount * 100);

/** The total of the last few `months` of a monthly series */
export const sumOfLast = (monthly, months) =>
  monthly.slice(-months).reduce((sum, value) => sum + toCents(value), 0) / 100;

/** Several series added up month by month */
const addUp = (series) =>
  Array.from(
    { length: MONTHS },
    (_, index) =>
      series.reduce((sum, monthly) => sum + toCents(monthly[index]), 0) / 100,
  );

// The most spent over the 12 months first. The colours go by this order, so
// they stay the same when the range changes.
const mostSpentFirst = (a, b) =>
  sumOfLast(b.spent, MONTHS) - sumOfLast(a.spent, MONTHS) ||
  a.name.localeCompare(b.name);

/**
 * The report. A monthly series has one amount a month, oldest first; `spent`
 * is above zero for money spent (below it when more was refunded).
 *
 * An envelope's `vendors` are what was spent from it at each; their `vendorID`
 * is 0 for the transactions without one.
 *
 * An envelope that is hidden or deleted is listed for what was spent from it,
 * without a budget; one with neither spending nor a budget is left out.
 *
 * @param {Object[]} rows - GET reports/spending
 * @returns {{
 *   months: string[],
 *   income: number[],
 *   spent: number[],
 *   groups: { catGroupID, name, spent, budget, envelopes:
 *     { categoryID, name, spent, budget, vendors:
 *       { vendorID, name, spent }[] }[] }[]
 * }} `months` are "2022-12", `budget` is a month's
 */
export function spendingReport({
  rows,
  categories,
  categoryGroups,
  timeOptions,
  vendors,
  endDate,
}) {
  const lastMonth = DateTime.fromISO(endDate).startOf("month");
  const months = Array.from({ length: MONTHS }, (_, index) =>
    lastMonth.minus({ months: MONTHS - 1 - index }).toFormat("yyyy-MM"),
  );
  const vendorNames = new Map(
    vendors.map((vendor) => [vendor.vendorID, vendor.vendorName]),
  );
  const rowsOf = Map.groupBy(rows, (row) => row.categoryID);
  const vendorsOf = (categoryID) =>
    [...Map.groupBy(rowsOf.get(categoryID) ?? [], (row) => row.vendorID ?? 0)]
      .map(([vendorID, own]) => {
        const amounts = new Map(own.map((row) => [row.date, row.amount]));
        return {
          vendorID,
          name: vendorNames.get(vendorID) ?? "No vendor",
          spent: months.map((date) => -(amounts.get(date) ?? 0) || 0),
        };
      })
      .sort(mostSpentFirst);
  const periodsAYear = new Map(
    timeOptions.map((option) => [option.timeOpID, option.timeOpLength]),
  );

  const envelopes = categories
    .filter(
      ({ categoryID }) =>
        categoryID !== AVAILABLE && categoryID !== ACCOUNT_TRANSFER,
    )
    .map((category) => {
      const ownVendors = vendorsOf(category.categoryID);
      return {
        categoryID: category.categoryID,
        catGroupID: category.catGroupID,
        name: category.categoryName,
        spent: addUp(ownVendors.map((one) => one.spent)),
        budget:
          category.categoryHidden || category.categoryDeleted
            ? 0
            : monthlyBudget(
                category.categoryBudget,
                periodsAYear.get(category.timeOpID),
              ),
        vendors: ownVendors,
      };
    })
    .filter(({ spent, budget }) => budget > 0 || spent.some(Boolean))
    .sort(mostSpentFirst);

  const groups = categoryGroups
    .map(({ catGroupID, catGroupName }) => {
      const own = envelopes.filter((one) => one.catGroupID === catGroupID);
      return {
        catGroupID,
        name: catGroupName,
        spent: addUp(own.map((one) => one.spent)),
        budget: own.reduce((sum, one) => sum + toCents(one.budget), 0) / 100,
        envelopes: own,
      };
    })
    .filter((group) => group.envelopes.length > 0)
    .sort(mostSpentFirst);

  return {
    months,
    income: addUp(vendorsOf(AVAILABLE).map((one) => one.spent)).map(
      (amount) => -amount || 0,
    ),
    spent: addUp(groups.map((group) => group.spent)),
    groups,
  };
}

/**
 * The lines of "Where it went" for the last few `months`: `items` (groups, a
 * group's envelopes or an envelope's vendors, in the report's order) with a
 * colour each, their total,
 * their budget for that time and their share of what was spent, most spent
 * first. Past the last of `colours` they share `otherColour`.
 */
export function spendingLines(items, months, colours, otherColour) {
  const lines = items
    .map((item, index) => ({
      item,
      name: item.name,
      colour: colours[index] ?? otherColour,
      total: sumOfLast(item.spent, months),
      budget: (toCents(item.budget ?? 0) * months) / 100,
    }))
    .filter((line) => line.total !== 0 || line.budget > 0)
    .sort((a, b) => b.total - a.total);
  const spent = lines.reduce((sum, line) => sum + Math.max(line.total, 0), 0);
  return lines.map((line) => ({
    ...line,
    share: spent > 0 ? Math.max(line.total, 0) / spent : 0,
  }));
}

/**
 * The donut's slices: a line each, with those in `otherColour` as one
 * "Everything else" (without an `item`). Nothing spent, no slice.
 */
export function spendingSlices(lines, otherColour) {
  const spent = lines.filter((line) => line.total > 0);
  const others = spent.filter((line) => line.colour === otherColour);
  const slices = spent
    .filter((line) => line.colour !== otherColour)
    .map(({ item, name, colour, total }) => ({
      id: name,
      label: name,
      value: total,
      color: colour,
      item,
    }));
  if (others.length === 0) return slices;
  return [
    ...slices,
    {
      id: "other",
      label: "Everything else",
      value: others.reduce((sum, line) => sum + toCents(line.total), 0) / 100,
      color: otherColour,
    },
  ];
}

/**
 * The bars' parts, month by month: `items` (as in `spendingLines`) with their
 * donut colours, those past the last of `colours` as one "Everything else".
 * Nothing spent all year, no part.
 */
export function monthlySeries(items, colours, otherColour) {
  const spent = items.filter((item) => item.spent.some(Boolean));
  const others = spent.filter((item) => items.indexOf(item) >= colours.length);
  const series = spent
    .filter((item) => !others.includes(item))
    .map((item) => ({
      label: item.name,
      data: item.spent,
      color: colours[items.indexOf(item)],
    }));
  if (others.length === 0) return series;
  return [
    ...series,
    {
      label: "Everything else",
      data: addUp(others.map((item) => item.spent)),
      color: otherColour,
    },
  ];
}
