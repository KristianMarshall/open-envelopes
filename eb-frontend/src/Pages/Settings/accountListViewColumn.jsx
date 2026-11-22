import { AccountCard } from "./AccountCard";

// The grid's list view column; a constant so the grid isn't given a new one
// on every render
export const accountListViewColumn = {
  field: "listColumn",
  renderCell: ({ row }) => <AccountCard row={row} />,
};
