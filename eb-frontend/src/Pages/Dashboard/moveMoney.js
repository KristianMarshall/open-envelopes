const AVAILABLE_TO_BUDGET = 1;

/**
 * What the "Move money" transfer dialog starts with for a Dashboard
 * envelope: it is the destination, the money comes from Available to Budget,
 * and an overspent envelope asks for its shortfall (the amount as text, to the
 * cent), otherwise no amount. The source is left for the user to pick when
 * Available to Budget can't be it: it has less than the shortfall, or it is
 * the one that is overspent.
 *
 * @param {object} row - The envelope's Dashboard row
 * @param {number} available - Available to Budget's balance
 */
export function moveMoneyDefaults(row, available) {
  const shortfall =
    row.Balance < 0 ? Math.round(-row.Balance * 100) / 100 : null;
  const pickSource =
    shortfall != null &&
    (row.categoryID === AVAILABLE_TO_BUDGET || available < shortfall);
  return {
    fromCategoryID: pickSource ? null : AVAILABLE_TO_BUDGET,
    toCategoryID: row.categoryID,
    amount: shortfall == null ? "" : String(shortfall),
  };
}
