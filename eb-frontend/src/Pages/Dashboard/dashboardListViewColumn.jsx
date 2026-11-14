import { EnvelopeCard } from "./EnvelopeCard";

// The grid's list view column; a constant so the grid isn't given a new one
// on every render
export const dashboardListViewColumn = {
  field: "listColumn",
  renderCell: ({ row }) => <EnvelopeCard row={row} />,
};
