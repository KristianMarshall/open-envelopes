const AVAILABLE_TO_BUDGET = 1;

/**
 * What the "Move money" transfer dialog starts with for a Dashboard
 * envelope: it is the destination, the money comes from Available to Budget,
 * and an overspent envelope asks for its shortfall (the amount as text, to the
 * cent), otherwise no amount. Available to Budget can't cover itself, so there
 * the source is left for the user to pick.
 */
export function moveMoneyDefaults(row) {
  const shortfall =
    row.Balance < 0 ? Math.round(-row.Balance * 100) / 100 : null;
  return {
    fromCategoryID:
      row.categoryID === AVAILABLE_TO_BUDGET ? null : AVAILABLE_TO_BUDGET,
    toCategoryID: row.categoryID,
    amount: shortfall == null ? "" : String(shortfall),
  };
}
