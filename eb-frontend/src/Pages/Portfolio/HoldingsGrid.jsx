// The Portfolio page's holdings: one row per security per account, with a
// total row (MUI's aggregation). Read-only: holdings come from the activity
// log. Phones get cards (list view).
import { Box, Typography } from "@mui/material";
import StripedDataGrid from "../../Components/StripedDataGrid";
import useListView from "../../Hooks/useListView";
import usePageMediaQuery from "../../Hooks/usePageMediaQuery";
import { currencyFormatter } from "../../utils/common";
import { mockAccounts } from "./mockPortfolio";
import { holdingListViewColumn } from "./portfolioListViewColumns";
import {
  formatOwnCurrency,
  formatPercent,
  formatShares,
} from "./portfolioFormat";

const signClass = ({ value }) =>
  value > 0 ? "positive" : value < 0 ? "negative" : "";

const cad = (value) =>
  value === undefined || value === null ? "" : currencyFormatter.format(value);

const columns = [
  {
    field: "symbol",
    headerName: "Holding",
    // Takes the room the page has to spare, so the grid fills its width
    flex: 1,
    minWidth: 230,
    renderCell: ({ row, value, rowNode }) =>
      rowNode.type === "pinnedRow" ? (
        <Typography variant="body2" sx={{ fontWeight: "bold" }}>
          Total
        </Typography>
      ) : (
        // One line, so it fits every row density: the symbol, then the name
        <Box
          sx={{
            height: "100%",
            display: "flex",
            alignItems: "center",
            minWidth: 0,
          }}
        >
          <Typography variant="body2" noWrap title={row.name}>
            <Box component="span" sx={{ fontWeight: "bold" }}>
              {value}
            </Box>
            <Box component="span" sx={{ color: "text.secondary", ml: 1 }}>
              {row.name}
            </Box>
          </Typography>
        </Box>
      ),
  },
  {
    field: "portfolioAccountID",
    headerName: "Account",
    type: "singleSelect",
    valueOptions: mockAccounts,
    getOptionValue: (option) => option.portfolioAccountID,
    getOptionLabel: (option) => option.portfolioAccountName,
    width: 130,
  },
  {
    field: "shares",
    headerName: "Shares",
    type: "number",
    width: 90,
    valueFormatter: formatShares,
  },
  {
    field: "avgCost",
    headerName: "Avg cost",
    type: "number",
    width: 110,
    renderCell: ({ row, value }) => formatOwnCurrency(value, row.currency),
  },
  {
    field: "price",
    headerName: "Price",
    type: "number",
    width: 110,
    renderCell: ({ row, value }) => formatOwnCurrency(value, row.currency),
  },
  {
    field: "dayChangePct",
    headerName: "Today",
    type: "number",
    width: 85,
    valueFormatter: formatPercent,
    cellClassName: signClass,
  },
  {
    field: "value",
    headerName: "Value (CAD)",
    type: "number",
    width: 130,
    valueFormatter: cad,
  },
  {
    field: "gain",
    headerName: "Gain (CAD)",
    type: "number",
    width: 125,
    valueFormatter: cad,
    cellClassName: signClass,
  },
  {
    field: "gainPct",
    headerName: "Gain",
    type: "number",
    width: 85,
    valueFormatter: formatPercent,
    cellClassName: signClass,
  },
];

// The rows come sorted (largest first, cash last), so no sort is set
const initialState = {
  aggregation: { model: { value: "sum", gain: "sum" } },
};

export default function HoldingsGrid({ rows, showAccount }) {
  const { isListView, gridProps } = useListView(holdingListViewColumn);
  // On the inner screen the detail columns give way, so the value and the
  // gain stay in view without scrolling sideways
  const isNarrow = usePageMediaQuery("down", "lg");
  const columnVisibilityModel = {
    portfolioAccountID: showAccount,
    shares: !isNarrow,
    avgCost: !isNarrow,
    dayChangePct: !isNarrow,
    gainPct: !isNarrow,
  };

  return (
    <StripedDataGrid
      key={`${showAccount}-${isNarrow}`}
      rows={rows}
      columns={columns}
      autoHeight
      hideFooter
      disableRowSelectionOnClick
      // List view would draw the total row as a card of its own; the
      // page's figures above already give the total
      disableAggregation={isListView}
      columnVisibilityModel={columnVisibilityModel}
      initialState={{
        ...initialState,
        columns: { columnVisibilityModel },
      }}
      getAggregationPosition={() => "footer"}
      {...gridProps}
    />
  );
}
