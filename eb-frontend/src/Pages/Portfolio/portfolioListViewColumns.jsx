import { ActivityCard, HoldingCard } from "./PortfolioCards";

export const holdingListViewColumn = {
  field: "listColumn",
  renderCell: ({ row }) => <HoldingCard row={row} />,
};

export const activityListViewColumn = {
  field: "listColumn",
  renderCell: ({ row }) => <ActivityCard row={row} />,
};
