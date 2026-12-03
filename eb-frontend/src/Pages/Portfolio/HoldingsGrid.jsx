// The Portfolio's holdings: a row per security per account and a Cash row per
// account (with its pending cash), and a total row. Read-only: holdings come
// from the activity log, except a security row's "Set a closing price"
// action. Phones get cards (list view). A value that isn't known yet is a
// dash. A security's symbol (a tapped card on a phone) opens its holding
// view.
import { useMemo, useState } from "react";
import { useRevalidator } from "react-router";
import { GridActionsCell, GridActionsCellItem } from "#mui-x/dataGrid";
import { PriceChange } from "@mui/icons-material";
import { Box, Typography } from "@mui/material";
import StripedDataGrid from "../../Components/StripedDataGrid";
import useListView from "../../Hooks/useListView";
import usePageMediaQuery from "../../Hooks/usePageMediaQuery";
import { formatMoney } from "../../utils/common";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { MoneyCell } from "../../Components/CustomColumns";
import { SharesCell } from "./PortfolioCards";
import { totalRowOf } from "./portfolioData";
import HoldingLink from "./HoldingLink";
import { holdingListViewColumnFor } from "./portfolioListViewColumns";
import { ManualPriceDialog } from "./SecurityDialogs";
import {
  cadText,
  formatOwnCurrency,
  formatPercent,
  sharesText,
  signClass,
} from "./portfolioFormat";

const getRowId = (row) => row.rowID;

// A column that only securities have: empty on the Cash and Total rows
const onlySecurities = (format) => (value, row) =>
  row.isCash || row.isTotal ? "" : format(value, row);

function HoldingCell({ row }) {
  // The Cash row's pending amount follows privacy mode
  usePrivacyMode();
  if (row.isTotal)
    return (
      <Typography variant="body2" sx={{ fontWeight: "bold" }}>
        Total
      </Typography>
    );
  // One line, so it fits every row density: the symbol, then the name
  return (
    <Typography variant="body2" noWrap title={row.name}>
      {row.isCash ? (
        <Box component="span" sx={{ fontWeight: "bold" }}>
          {row.symbol}
        </Box>
      ) : (
        <HoldingLink securityID={row.securityID} sx={{ fontWeight: "bold" }}>
          {row.symbol}
        </HoldingLink>
      )}{" "}
      <Box component="span" sx={{ color: "text.secondary", ml: 1 }}>
        {row.isCash && row.pendingCash
          ? `${formatMoney(row.pendingCash)} pending`
          : row.name}
      </Box>
    </Typography>
  );
}

const columnsFor = (accounts, setPriceFor) => [
  {
    field: "symbol",
    headerName: "Holding",
    // Takes the room the page has to spare, so the grid fills its width
    flex: 1,
    minWidth: 230,
    renderCell: (params) => (
      <Box
        sx={{
          height: "100%",
          display: "flex",
          alignItems: "center",
          minWidth: 0,
        }}
      >
        <HoldingCell row={params.row} />
      </Box>
    ),
  },
  {
    field: "portfolioAccountID",
    headerName: "Account",
    type: "singleSelect",
    valueOptions: accounts,
    getOptionValue: (account) => account.portfolioAccountID,
    getOptionLabel: (account) => account.portfolioAccountName,
    width: 130,
  },
  {
    field: "shares",
    headerName: "Shares",
    type: "number",
    width: 90,
    valueFormatter: onlySecurities(sharesText),
    renderCell: (params) => <SharesCell {...params} />,
  },
  {
    field: "avgCost",
    headerName: "Avg cost",
    type: "number",
    width: 110,
    valueFormatter: onlySecurities((value, row) =>
      formatOwnCurrency(value, row.currency),
    ),
  },
  {
    field: "price",
    headerName: "Price",
    type: "number",
    width: 110,
    valueFormatter: onlySecurities((value, row) =>
      formatOwnCurrency(value, row.currency),
    ),
  },
  {
    field: "dayChangePct",
    headerName: "Today",
    type: "number",
    width: 85,
    valueFormatter: onlySecurities(formatPercent),
    cellClassName: signClass,
  },
  {
    field: "value",
    headerName: "Value (CAD)",
    type: "number",
    width: 130,
    valueFormatter: cadText,
    renderCell: (params) => <MoneyCell {...params} />,
  },
  {
    field: "gain",
    headerName: "Gain (CAD)",
    type: "number",
    width: 125,
    // The total row has a gain, a Cash row none
    valueFormatter: (value, row) => (row.isCash ? "" : cadText(value)),
    renderCell: (params) => <MoneyCell {...params} />,
    cellClassName: signClass,
  },
  {
    field: "gainPct",
    headerName: "Gain",
    type: "number",
    width: 85,
    valueFormatter: onlySecurities(formatPercent),
    cellClassName: signClass,
  },
  {
    field: "actions",
    type: "actions",
    headerName: "Actions",
    width: 50,
    renderCell: (params) =>
      params.row.isCash || params.row.isTotal ? null : (
        <GridActionsCell {...params}>
          <GridActionsCellItem
            icon={<PriceChange />}
            label="Set a closing price"
            onClick={() => setPriceFor(params.row.securityID)}
          />
        </GridActionsCell>
      ),
  },
];

/**
 * `rows` are `holdingRowsOf`'s; the Account column shows when `showAccount`
 * (the page shows every account). `securities` are the saved ones, for the
 * closing price dialog a row's action opens. A tapped card calls
 * `onOpenHolding(securityID)`.
 */
export default function HoldingsGrid({
  rows,
  accounts,
  securities,
  showAccount,
  onOpenHolding,
}) {
  const { revalidate } = useRevalidator();
  // The security whose closing price is being set, or null
  const [priceFor, setPriceFor] = useState(null);
  const listViewColumn = useMemo(
    () => holdingListViewColumnFor(setPriceFor),
    [],
  );
  const openRow = (row) => {
    if (!row.isCash) onOpenHolding(row.securityID);
  };
  const { isListView, gridProps } = useListView(listViewColumn, {
    onRowClick: ({ row }) => openRow(row),
    onCellKeyDown: ({ row }, event) => {
      if (event.key === "Enter") openRow(row);
    },
  });
  // On the inner screen the detail columns give way, so the value and the
  // gain stay in view without scrolling sideways
  const isNarrow = usePageMediaQuery("down", "lg");
  const columns = useMemo(() => columnsFor(accounts, setPriceFor), [accounts]);
  const pinnedRows = useMemo(() => ({ bottom: [totalRowOf(rows)] }), [rows]);
  const columnVisibilityModel = {
    portfolioAccountID: showAccount,
    shares: !isNarrow,
    avgCost: !isNarrow,
    dayChangePct: !isNarrow,
    gainPct: !isNarrow,
  };

  return (
    <>
      <StripedDataGrid
        layoutId="portfolioHoldings"
        key={`${showAccount}-${isNarrow}`}
        rows={rows}
        columns={columns}
        getRowId={getRowId}
        autoHeight
        hideFooter
        disableRowSelectionOnClick
        // The cards have no total (the page's figures above give it)
        pinnedRows={isListView ? undefined : pinnedRows}
        localeText={{ noRowsLabel: "No holdings yet" }}
        initialState={{ columns: { columnVisibilityModel } }}
        {...gridProps}
      />
      {priceFor !== null && (
        <ManualPriceDialog
          securities={securities}
          initialSecurity={securities.find((item) => item.securityID === priceFor)}
          onSaved={revalidate}
          onClose={() => setPriceFor(null)}
        />
      )}
    </>
  );
}
