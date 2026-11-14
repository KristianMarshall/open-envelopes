import { currencyFormatter, monthlyBudget } from "../../utils/common";

const AVAILABLE_TO_BUDGET = 1;
const money = (value) => currencyFormatter.format(value || 0);

/**
 * What an envelope's list view card says for the month on the Dashboard.
 *
 * - `details`: what was spent (or received) and what was budgeted (moved in),
 *   "of" the monthly budget when the envelope has one. Available to Budget
 *   has no budget of its own: it shows the month's income and what was
 *   budgeted out of it.
 * - `progress`: how much of the monthly budget was moved in, 0 to 1, or null
 *   without a budget.
 *
 * @param {object} row - A row of the dashboard loader
 * @returns {{ title: string, details: string, progress: number|null }}
 */
export function envelopeCardText(row) {
  const activity = row.Activity || 0;
  const budgeted = row["Total Budgeted"] || 0;

  if (row.categoryID === AVAILABLE_TO_BUDGET)
    return {
      title: row.Envelope,
      details: `Income ${money(activity)} · Budgeted ${money(-budgeted)}`,
      progress: null,
    };

  const monthly = monthlyBudget(row.categoryBudget, row.timeOpLength);
  const flow =
    activity > 0 ? `Received ${money(activity)}` : `Spent ${money(-activity)}`;
  return {
    title: row.Envelope,
    details:
      monthly > 0
        ? `${flow} · Budgeted ${money(budgeted)} of ${money(monthly)}`
        : `${flow} · Budgeted ${money(budgeted)}`,
    progress: monthly > 0 ? Math.min(Math.max(budgeted / monthly, 0), 1) : null,
  };
}

/**
 * Adds each group's total balance to its header row (`groupBalance`), for the
 * list view's group headings. Rows are the loader's: a header row, then its
 * envelopes.
 */
export function withGroupBalances(rows) {
  let header = null;
  for (const row of rows) {
    if (row.header) {
      header = row;
      header.groupBalance = 0;
    } else if (header) header.groupBalance += row.Balance || 0;
  }
  return rows;
}
