import { ActivityCard, HoldingCard } from "./PortfolioCards";

// The grids' list view columns; constants so the grids aren't given new ones
// on every render
export const holdingListViewColumn = {
  field: "listColumn",
  renderCell: ({ row }) => <HoldingCard row={row} />,
};

export const activityListViewColumn = {
  field: "listColumn",
  renderCell: ({ row }) => <ActivityCard row={row} />,
};
