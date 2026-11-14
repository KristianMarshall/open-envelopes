import { NetWorthCard } from "./NetWorthCard";

// The grid's list view column; a constant so the grid isn't given a new one
// on every render
export const netWorthListViewColumn = {
  field: "listColumn",
  renderCell: ({ row }) => <NetWorthCard row={row} />,
};
