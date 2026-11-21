import { currencyFormatter, monthlyBudget } from "../../utils/common";

/**
 * What an envelope's list view card says on Budget Config: the name, the
 * monthly amount of its budget, and below them its group, its frequency (with
 * the budget per period when that isn't monthly) and whether it is hidden.
 *
 * @param {object} row - An envelope row of the Budget Config grid
 * @param {object} lookups
 * @param {Map<number, string>} lookups.groupNames - group ID to name
 * @param {Map<number, {timeOpName: string, timeOpLength: number}>} lookups.timeOptions - frequency ID to its row
 * @param {number} [lookups.monthlyTimeOpID] - used by an envelope with no frequency
 * @returns {{ title: string, amount: string, details: string }}
 */
export function budgetCardText(
  row,
  { groupNames, timeOptions, monthlyTimeOpID },
) {
  const frequency = timeOptions.get(row.timeOpID ?? monthlyTimeOpID);
  const isMonthly = !frequency || frequency.timeOpLength === 12;
  const parts = [groupNames.get(row.catGroupID) ?? "No group"];
  if (frequency)
    parts.push(
      isMonthly
        ? frequency.timeOpName
        : `${frequency.timeOpName} ${currencyFormatter.format(row.categoryBudget || 0)}`,
    );
  if (row.categoryHidden) parts.push("Hidden");
  return {
    title: row.categoryName,
    amount: currencyFormatter.format(
      monthlyBudget(row.categoryBudget, frequency?.timeOpLength),
    ),
    details: parts.join(" · "),
  };
}
