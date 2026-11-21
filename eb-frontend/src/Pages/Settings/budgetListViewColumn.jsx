import { BudgetCard } from "./BudgetCard";

// The grid's list view column; a constant so the grid isn't given a new one
// on every render
export const budgetListViewColumn = {
  field: "listColumn",
  renderCell: ({ row }) => <BudgetCard row={row} />,
};
