// The grids' list view columns (cards). Constants, so the grids aren't given
// new ones on every render; kept out of the cards' file, which fast refresh
// wants to export components only.
import { ActivityCard, HoldingCard } from "./PortfolioCards";

// Made once per grid, with the function that opens the closing price dialog
export const holdingListViewColumnFor = (onSetPrice) => ({
  field: "listColumn",
  renderCell: ({ row }) => <HoldingCard row={row} onSetPrice={onSetPrice} />,
});

export const activityListViewColumn = {
  field: "listColumn",
  renderCell: ({ row }) => <ActivityCard row={row} />,
};
