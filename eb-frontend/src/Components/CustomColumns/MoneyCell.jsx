// A money column's cell: what the column's valueFormatter wrote, or `$••••`
// while privacy mode is on (`Privacy/privacyMode.js`). Only the display
// hides: the valueFormatter stays real, since the grid's copy, paste, fill
// handle and exports and the assistant's `read_screen` read it. Grid cells
// are memoized, so the cell subscribes to the switch itself. A money column
// sets `renderCell: (params) => <MoneyCell {...params} />` (`currencyColumn`
// does); pinned and grouped rows' totals render through it too. Only numbers
// hide: an empty cell stays empty and a formula's error (`#DIV/0!`) shows.
import { HIDDEN_AMOUNT } from "../../utils/common";
import { usePrivacyMode } from "../../Privacy/privacyMode";

export function MoneyCell({ value, formattedValue }) {
  const hidden = usePrivacyMode();
  if (hidden && typeof value === "number" && formattedValue) return HIDDEN_AMOUNT;
  return formattedValue ?? value ?? null;
}
