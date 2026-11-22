// Saved valuations by account and security, with a compact phone view.
import { Box, Typography } from "@mui/material";
import StripedDataGrid from "../../Components/StripedDataGrid";
import useListView from "../../Hooks/useListView";
import usePageMediaQuery from "../../Hooks/usePageMediaQuery";
import { holdingListViewColumn } from "./portfolioListViewColumns";
import { formatCad, formatOwnCurrency, formatPercent, formatShares, signedCurrencyColour } from "./portfolioFormat";

const getRowId = (row) => `${row.portfolioAccountID}:${row.securityID ?? "cash"}`;
const signed = ({ value }) => <Box component="span" sx={{ color: signedCurrencyColour(value) }}>{formatCad(value)}</Box>;
const columns = [
  {
    field: "symbol", headerName: "Holding", flex: 1, minWidth: 145,
    renderCell: ({ row, value }) => <Typography variant="body2" component="span" noWrap title={row.name}>
      <Box component="span" sx={{ fontWeight: "bold" }}>{value}</Box>
      {row.name && <Box component="span" sx={{ color: "text.secondary", ml: 1 }}>{row.name}</Box>}
    </Typography>,
  },
  { field: "accountName", headerName: "Account", width: 130 },
  { field: "shares", headerName: "Shares", type: "number", width: 90, valueFormatter: formatShares },
  { field: "avgCost", headerName: "Avg cost", type: "number", width: 110, renderCell: ({ row, value }) => formatOwnCurrency(value, row.currency, 4) },
  { field: "price", headerName: "Price", type: "number", width: 110, renderCell: ({ row, value }) => formatOwnCurrency(value, row.currency, 4) },
  { field: "today", headerName: "Today (CAD)", type: "number", width: 110, renderCell: signed },
  { field: "value", headerName: "Value (CAD)", type: "number", width: 115, valueFormatter: formatCad },
  { field: "gain", headerName: "Gain (CAD)", type: "number", width: 115, renderCell: signed },
  { field: "gainPct", headerName: "Gain", type: "number", width: 90, valueFormatter: formatPercent },
];
const pageSizes = [10, 25, 50];
const initialState = { pagination: { paginationModel: { page: 0, pageSize: 10 } } };

export default function HoldingsGrid({ rows, showAccount }) {
  const { gridProps } = useListView(holdingListViewColumn);
  const narrow = usePageMediaQuery("down", "lg");
  return (
    <StripedDataGrid rows={rows} columns={columns} getRowId={getRowId} autoHeight disableRowSelectionOnClick
      pageSizeOptions={pageSizes} initialState={initialState}
      columnVisibilityModel={{ accountName: showAccount && !narrow, shares: !narrow, avgCost: !narrow, today: !narrow, gainPct: !narrow }}
      localeText={{ noRowsLabel: "No holdings for this date" }} {...gridProps} />
  );
}
