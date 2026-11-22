// The Portfolio page's activity log: buys, sells, deposits, withdrawals and
// dividends, newest first. In the real page it is edited inline with undo,
// like Envelope Transfer; the mock-up's edits stay in the browser.
import { use } from "react";
import { Add } from "@mui/icons-material";
import { Toolbar } from "#mui-x/dataGrid";
import StripedDataGrid from "../../Components/StripedDataGrid";
import ToolbarActionButton from "../../Components/ToolbarActionButton";
import DataGridQuickFilter from "../../Components/DataGridQuickFilter";
import { dateColumn } from "../../Components/CustomColumns";
import useListView, {
  LIST_VIEW_TOOLBAR_PADDING,
} from "../../Hooks/useListView";
import { StateContext } from "../../Context";
import { currencyFormatter } from "../../utils/common";
import { mockAccounts } from "./mockPortfolio";
import { activityListViewColumn } from "./portfolioListViewColumns";
import { ActivityTypeChip } from "./PortfolioCards";
import { formatOwnCurrency, formatShares } from "./portfolioFormat";
import { SymbolEditCell } from "./SymbolEditCell";

const ACTIVITY_TYPE_OPTIONS = [
  { value: "buy", label: "Buy" },
  { value: "sell", label: "Sell" },
  { value: "deposit", label: "Deposit" },
  { value: "withdrawal", label: "Withdrawal" },
  { value: "dividend", label: "Dividend" },
];

const signClass = ({ value }) =>
  value > 0 ? "positive" : value < 0 ? "negative" : "";

const columns = [
  { field: "date", headerName: "Date", ...dateColumn },
  {
    field: "portfolioAccountID",
    headerName: "Account",
    type: "singleSelect",
    valueOptions: mockAccounts,
    getOptionValue: (option) => option.portfolioAccountID,
    getOptionLabel: (option) => option.portfolioAccountName,
    width: 130,
    editable: true,
  },
  {
    field: "type",
    headerName: "Type",
    type: "singleSelect",
    valueOptions: ACTIVITY_TYPE_OPTIONS,
    width: 115,
    editable: true,
    renderCell: ({ value }) => <ActivityTypeChip type={value} />,
  },
  {
    field: "symbol",
    headerName: "Symbol",
    // Room for "VGRO.TO" beside the edit cell's clear and open buttons
    width: 160,
    editable: true,
    renderEditCell: (params) => <SymbolEditCell {...params} />,
  },
  {
    field: "amount",
    headerName: "Amount (CAD)",
    type: "number",
    width: 125,
    valueFormatter: (value) => currencyFormatter.format(value),
    cellClassName: signClass,
  },
  {
    field: "shares",
    headerName: "Shares",
    type: "number",
    width: 85,
    editable: true,
    valueFormatter: formatShares,
  },
  {
    field: "price",
    headerName: "Price",
    type: "number",
    width: 110,
    editable: true,
    renderCell: ({ row, value }) => formatOwnCurrency(value, row.currency),
  },
  {
    field: "rate",
    headerName: "USD/CAD",
    type: "number",
    width: 90,
    editable: true,
    // Only a USD security's trade has a rate worth showing
    renderCell: ({ row, value }) =>
      row.currency === "USD" ? value?.toFixed(4) : "",
  },
  {
    field: "fee",
    headerName: "Fee",
    type: "number",
    width: 80,
    editable: true,
    renderCell: ({ row, value }) =>
      value ? formatOwnCurrency(value, row.currency) : "",
  },
  // Takes the room the page has to spare, so the grid fills its width
  { field: "memo", headerName: "Memo", flex: 1, minWidth: 170, editable: true },
];

const initialState = {
  sorting: { sortModel: [{ field: "date", sort: "desc" }] },
  pagination: { paginationModel: { pageSize: 10 } },
};

function ActivityToolbar({ isListView }) {
  const { setSnackbar } = use(StateContext);
  return (
    <Toolbar
      sx={{
        justifyContent: "flex-end",
        gap: { xs: 0.5, sm: 2 },
        ...(isListView && { px: LIST_VIEW_TOOLBAR_PADDING }),
      }}
    >
      <ToolbarActionButton
        label="Add activity"
        Icon={Add}
        onClick={() =>
          setSnackbar({ children: "Mock-up: adding comes in phase 3" })
        }
      />
      <DataGridQuickFilter
        label="Search activity"
        clearLabel="Clear activity search"
      />
    </Toolbar>
  );
}

const slots = { toolbar: ActivityToolbar };

export default function ActivityGrid({ rows }) {
  const { isListView, gridProps } = useListView(activityListViewColumn);
  return (
    <StripedDataGrid
      rows={rows}
      columns={columns}
      autoHeight
      editMode="row"
      disableRowSelectionOnClick
      showToolbar
      slots={slots}
      slotProps={{ toolbar: { isListView } }}
      initialState={initialState}
      pageSizeOptions={[10, 25, 50]}
      {...gridProps}
    />
  );
}
