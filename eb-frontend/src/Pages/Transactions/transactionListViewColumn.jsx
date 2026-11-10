import { TransactionCard } from "./TransactionCard";

// The grid's list view column; a constant so the grid isn't given a new one
// on every render
export const transactionListViewColumn = {
  field: "listColumn",
  renderCell: ({ row }) => <TransactionCard row={row} />,
};
