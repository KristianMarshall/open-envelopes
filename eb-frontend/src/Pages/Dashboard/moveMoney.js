/**
 * What the "Move money here" transfer dialog starts with for a Dashboard
 * envelope: it is the destination, the money comes from Available to Budget
 * (the dialog's default source), and an overspent envelope asks for its
 * shortfall (the amount as text, to the cent), otherwise no amount.
 */
export function moveMoneyDefaults(row) {
  const shortfall =
    row.Balance < 0 ? Math.round(-row.Balance * 100) / 100 : null;
  return {
    toCategoryID: row.categoryID,
    amount: shortfall == null ? "" : String(shortfall),
  };
}
