import { TransferCard } from "./TransferCard";

// The grid's list view column; a constant so the grid isn't given a new one
// on every render
export const transferListViewColumn = {
  field: "listColumn",
  renderCell: ({ row }) => <TransferCard row={row} />,
};
