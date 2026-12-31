import { useLoaderData, useRevalidator } from "react-router";
import {
  Box,
  IconButton,
  Popover,
  Stack,
  Typography,
  useTheme,
} from "@mui/material";
import usePageMediaQuery from "../../Hooks/usePageMediaQuery";
import { fetchWrapper } from "../../utils/api";
import {
  GridActionsCell,
  GridActionsCellItem,
  Toolbar,
  useGridApiRef,
} from "#mui-x/dataGrid";
import { Add, Delete, InfoOutlined, LockOutlined, Settings } from "@mui/icons-material";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DateTime } from "luxon";
import MonthSelector from "../../Components/MonthSelector";
import ChartOptions from "../../Components/ChartOptions";
import ToolbarActionButton from "../../Components/ToolbarActionButton";
import useSSEvents from "../../Hooks/useSSEvents";
import { useAssistantGrid } from "../../Assistant/assistantGrids";
import { deleteEntry, saveEntry } from "../../Undo/resources/netWorth";
import useUndoGrid from "../../Undo/useUndoGrid";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { dateColumn, currencyColumn } from "../../Components/CustomColumns";
import { NetWorthEditCell } from "../../Components/CustomEditCells";
import useSavedSetting from "../../SavedLayouts/useSavedSetting";
import useListView, {
  LIST_VIEW_TOOLBAR_PADDING,
} from "../../Hooks/useListView";
import ListViewSortControl from "../../Components/ListViewSortControl";
import DataGridQuickFilter from "../../Components/DataGridQuickFilter";
import { netWorthListViewColumn } from "./netWorthListViewColumn";
import Loans from "./Loans";
import NetWorthEditDialog from "./NetWorthEditDialog";
import NetWorthSettings from "./NetWorthSettings";
import NetWorthBrush from "./NetWorthBrush";
import { visibleMonths } from "./netWorthSpan";
import rowsToShow from "./rowsToShow";
import {
  BarPlot,
  ChartsAxisHighlight,
  ChartsBrushOverlay,
  ChartsLegend,
  ChartsReferenceLine,
  ChartsTooltip,
  ChartsXAxis,
  ChartsYAxis,
  LinePlot,
  MarkPlot,
  ChartsDataProvider,
  ChartsSurface,
  ChartsWrapper,
} from "#mui-x/charts";
import {
  formatMoney,
  formatMoneyNoCents,
  getCurrencyColour,
  moneyAxisFormatter,
  updateSearchParamsNoNavigation,
} from "../../utils/common";
import { usePrivacyMode } from "../../Privacy/privacyMode";

// A hue family for each kind of series: budget accounts are blue, assets
// green and liabilities red. Each series keeps its own shade (see
// buildSeriesColours), and the cycle only repeats past six of one kind.
const colourPalette = {
  account: ["#08519c", "#2171b5", "#4292c6", "#6baed6", "#9ecae1", "#c6dbef"],
  asset: ["#006d2c", "#238b45", "#41ab5d", "#74c476", "#a1d99b", "#c7e9c0"],
  liability: ["#a50f15", "#cb181d", "#ef3b2c", "#fb6a4a", "#fc9272", "#fcbba1"],
};

const highlightScope = {
  highlighted: "series",
  faded: "global",
};

const hiddenSeriesParam = "hiddenNetWorth";

// The tooltips' amounts; the axis's labels are moneyAxisFormatter's
const formatCurrency = (value) => formatMoneyNoCents(value);

const yAxis = [
  {
    id: "dollars",
    scaleType: "linear",
    domainSeries: "visible",
    width: 56,
  },
];

// On a phone the chart shows the last six months and is shorter
const smallMonthCount = 6;
const chartHeight = 400;
const smallChartHeight = 300;

const explanation =
  "Budget accounts are included automatically. Each asset and liability keeps the value of its latest entry until you add a newer one, so enter 0 when something is sold or paid off. Liabilities always count against net worth, with or without a minus sign.";

const gridInitialState = {
  sorting: {
    sortModel: [{ field: "netWorthDate", sort: "desc" }],
  },
  columns: {
    columnVisibilityModel: {
      newRow: false,
    },
  },
};

/**
 * Signs an entry's amount as the API does: an asset's is 0 or more and a
 * liability's 0 or less, whichever sign was typed. A row whose amount or item
 * isn't known yet is returned as it is, for the save to explain.
 */
function signRowAmount(row, netWorthCategoryMap) {
  const type = netWorthCategoryMap[row.netWorthCatID]?.netWorthCatType;
  const amount =
    row.netWorthAmt === "" || row.netWorthAmt === null
      ? NaN
      : Number(row.netWorthAmt);
  if (!type || !Number.isFinite(amount)) return row;

  const magnitude = Math.abs(amount);
  return {
    ...row,
    netWorthAmt:
      type === "liability" && magnitude !== 0 ? -magnitude : magnitude,
  };
}

/**
 * Gives every series a fixed shade of its family, by its position among all
 * the accounts or items (not just the ones in view), so that moving between
 * months doesn't repaint the chart.
 */
function buildSeriesColours(accounts, categories) {
  const colours = {};
  const assign = (keys, palette) =>
    keys.forEach((key, index) => {
      colours[key] = palette[index % palette.length];
    });

  const items = categories
    .filter((category) => !category.netWorthCatDeleted)
    .sort((a, b) => a.netWorthCatID - b.netWorthCatID);
  const itemKeys = (type) =>
    items
      .filter((item) => (item.netWorthCatType === "liability") === type)
      .map((item) => `item-${item.netWorthCatID}`);

  assign(
    accounts.map((account) => `account-${account.accountID}`),
    colourPalette.account,
  );
  assign(itemKeys(false), colourPalette.asset);
  assign(itemKeys(true), colourPalette.liability);
  return colours;
}

// The list view's sort menu: it has no column headers to sort by
const LIST_VIEW_SORTS = [
  { label: "Date, newest first", field: "netWorthDate", sort: "desc" },
  { label: "Date, oldest first", field: "netWorthDate", sort: "asc" },
  { label: "Amount, largest first", field: "netWorthAmt", sort: "desc" },
  { label: "Amount, smallest first", field: "netWorthAmt", sort: "asc" },
];

function TableToolbar({
  addTransaction,
  openSettings,
  isListView,
  onAddInDialog,
}) {
  return (
    <Toolbar
      sx={{
        justifyContent: "flex-end",
        gap: { xs: 0.5, sm: 2 },
        ...(isListView && { px: LIST_VIEW_TOOLBAR_PADDING }),
      }}
    >
      <ToolbarActionButton
        label="Settings"
        tour="net-worth-items"
        Icon={Settings}
        onClick={openSettings}
      />
      <ToolbarActionButton
        label="Add entry"
        tour="net-worth-add"
        Icon={Add}
        onClick={isListView ? onAddInDialog : addTransaction}
      />
      {isListView && <ListViewSortControl options={LIST_VIEW_SORTS} />}
      <DataGridQuickFilter
        label="Search entries"
        clearLabel="Clear entry search"
      />
    </Toolbar>
  );
}

const gridSlots = { toolbar: TableToolbar };

function Stat({ label, value, colour }) {
  // Re-renders when privacy mode flips: it shows an amount
  usePrivacyMode();
  return (
    <Box role="group" aria-label={label} sx={{ minWidth: 0 }}>
      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        {label}
      </Typography>
      <Typography
        variant="h6"
        component="p"
        sx={{
          color: colour,
          fontWeight: "bold",
          // Three figures share one row on a phone
          fontSize: { xs: "0.9rem", sm: "1.25rem" },
          whiteSpace: "nowrap",
        }}
      >
        {formatMoney(value)}
      </Typography>
    </Box>
  );
}

export default function NetWorth() {
  const searchParams = new URL(window.location.href).searchParams;
  const { revalidate } = useRevalidator();
  const theme = useTheme();
  const isSmall = usePageMediaQuery("down", "sm");
  // The loans go beside the entries when both fit
  const isWide = usePageMediaQuery("up", "bg");
  const [infoAnchor, setInfoAnchor] = useState(null);
  const {
    netWorthTransactions = [],
    netWorthCategories = [],
    netWorthCategoryMap,
    accounts = [],
    netWorthReport,
    loans = [],
    hasPortfolioLinks,
  } = useLoaderData();
  const refreshedPortfolioRef = useRef(false);
  useEffect(() => {
    if (!hasPortfolioLinks || refreshedPortfolioRef.current) return;
    refreshedPortfolioRef.current = true;
    fetchWrapper({
      method: "POST",
      url: "portfolio/refresh",
      body: { date: DateTime.now().toISODate() },
    }).catch((error) => console.warn("Could not refresh Portfolio for Net Worth", error));
  }, [hasPortfolioLinks]);
  const apiRef = useGridApiRef();
  // Undo and redo (the top bar): edits, added and deleted entries. Steps are
  // recorded from processRowUpdate and deleteTransaction below
  const history = useUndoGrid("netWorth", apiRef, {
    getRowId: (row) => row.netWorthID,
    isNewRow: (row) => Boolean(row.newRow),
  });
  const nextNetWorthTransactionIDRef = useRef(0);
  // On a phone the grid shows cards, and adding and editing use a dialog.
  // dialogRow: undefined = closed, null = a new entry, else the row
  const [dialogRow, setDialogRow] = useState();
  const { isListView, gridProps: listViewProps } = useListView(
    netWorthListViewColumn,
    {
      onRowClick: ({ row }) => {
        if (row.portfolioAccountID == null) setDialogRow(row);
      },
      onCellKeyDown: ({ row }, event) => {
        if (event.key === "Enter" && row.portfolioAccountID == null) setDialogRow(row);
      },
    },
  );
  useSSEvents(apiRef, "netWorth", "netWorthID");
  // Lets the budget assistant set this grid's view (filters, grouping, ...)
  const assistantGridProps = useAssistantGrid("net_worth_entries", apiRef);
  // The grid's rows are the loader's at first. After that the grid keeps them
  // current itself (edits, undo, SSE events): following every loader refresh
  // would replace them with a response that can be older than an undo, and the
  // grid's undo history would discard its steps. Only when the items change
  // (a new type re-signs entries without an event per entry) are the loader's
  // rows applied, keeping rows added here that they don't have (rowsToShow).
  const [tableData] = useState(netWorthTransactions);
  const categoriesKey = JSON.stringify(netWorthCategories);
  const appliedCategoriesKeyRef = useRef(categoriesKey);
  useEffect(() => {
    if (appliedCategoriesKeyRef.current === categoriesKey) return;
    appliedCategoriesKeyRef.current = categoriesKey;
    // setRows (not updateRows) also drops the entries of a deleted item
    const gridRows = apiRef.current
      .getAllRowIds()
      .map((id) => apiRef.current.getRow(id))
      .filter(Boolean);
    apiRef.current.setRows(
      rowsToShow(netWorthTransactions, gridRows, netWorthCategoryMap),
    );
  }, [apiRef, categoriesKey, netWorthTransactions, netWorthCategoryMap]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // A shared link's switches win over the ones saved on this device.
  // Phone-width and wider screens keep their own legend choice (the Fold's
  // cover and inner screens), as their defaults differ.
  const [legendSwitch, setLegendSwitch] = useSavedSetting(
    "netWorthChart",
    isSmall ? "legendPhone" : "legend",
    !isSmall,
    searchParams.get("legend") !== null
      ? searchParams.get("legend") !== "false"
      : undefined,
  );
  const [stackSwitch, setStackSwitch] = useSavedSetting(
    "netWorthChart",
    "stacked",
    true,
    searchParams.get("stack") !== null
      ? searchParams.get("stack") !== "false"
      : undefined,
  );
  const [hiddenSeries, setHiddenSeries] = useState(
    () => searchParams.get(hiddenSeriesParam)?.split(",").filter(Boolean) ?? [],
  );
  const lastLegendClickRef = useRef(null);
  const seriesIds = [...netWorthReport.series.map((item) => item.key), "net"];
  const seriesCount = seriesIds.length;
  // Privacy mode hides the axis's labels and the tooltips' amounts, and
  // re-renders the page's figures and the brush's labels
  const amountsHidden = usePrivacyMode();
  const chartYAxis = useMemo(
    () => [
      {
        ...yAxis[0],
        domainSeries: hiddenSeries.length === seriesCount ? "all" : "visible",
        valueFormatter: moneyAxisFormatter(amountsHidden),
      },
    ],
    [hiddenSeries.length, seriesCount, amountsHidden],
  );

  const hiddenItems = useMemo(
    () =>
      hiddenSeries.map((seriesId) => ({
        type: seriesId === "net" ? "line" : "bar",
        seriesId,
      })),
    [hiddenSeries],
  );
  const handleLegendItemClick = (event, item) => {
    const isSolo =
      hiddenSeries.length === seriesIds.length - 1 &&
      !hiddenSeries.includes(item.seriesId);
    const previousClick = lastLegendClickRef.current;
    const isDoubleClick =
      event.detail === 2 ||
      (previousClick?.seriesId === item.seriesId &&
        event.timeStamp - previousClick.timeStamp <= 500);
    if (isDoubleClick) {
      const hiddenSeriesIds =
        previousClick?.seriesId === item.seriesId && previousClick.isSolo
          ? []
          : seriesIds.filter((seriesId) => seriesId !== item.seriesId);
      lastLegendClickRef.current = null;
      setHiddenSeries(hiddenSeriesIds);
      updateSearchParamsNoNavigation(
        hiddenSeriesParam,
        hiddenSeriesIds.join(","),
      );
      return;
    }
    lastLegendClickRef.current = {
      seriesId: item.seriesId,
      isSolo,
      timeStamp: event.timeStamp,
    };
    const hiddenSeriesIds = hiddenSeries.includes(item.seriesId)
      ? hiddenSeries.filter((seriesId) => seriesId !== item.seriesId)
      : [...hiddenSeries, item.seriesId];
    setHiddenSeries(hiddenSeriesIds);
    updateSearchParamsNoNavigation(
      hiddenSeriesParam,
      hiddenSeriesIds.join(","),
    );
  };

  const seriesColours = useMemo(
    () => buildSeriesColours(accounts, netWorthCategories),
    [accounts, netWorthCategories],
  );

  // One row per month holding each series' value and the Net line
  const dataset = useMemo(
    () =>
      (isSmall
        ? netWorthReport.months.slice(-smallMonthCount)
        : netWorthReport.months
      ).map((month) => ({
        date: DateTime.fromISO(month.date).toFormat("LLL yyyy"),
        net: month.net,
        // An item with no entry yet has no value, which charts as 0
        ...Object.fromEntries(
          Object.entries(month.values).map(([key, value]) => [key, value ?? 0]),
        ),
      })),
    [netWorthReport, isSmall],
  );

  // What a dragged span measures: Net, or the items the legend leaves shown
  const brushMonths = useMemo(
    () =>
      visibleMonths(
        dataset,
        netWorthReport.series.map((item) => item.key),
        hiddenSeries,
      ),
    [dataset, netWorthReport, hiddenSeries],
  );

  const xAxis = useMemo(
    () => [
      {
        id: "months",
        data: dataset.map((row) => row.date),
        scaleType: "band",
        height: 56,
      },
    ],
    [dataset],
  );

  const series = useMemo(
    () => [
      ...netWorthReport.series.map((item) => ({
        type: "bar",
        id: item.key,
        dataKey: item.key,
        stack: stackSwitch ? "A" : item.key,
        label: item.name,
        color: seriesColours[item.key],
        valueFormatter: formatCurrency,
        highlightScope,
      })),
      {
        type: "line",
        id: "net",
        label: "Net",
        dataKey: "net",
        color: "#F0A202",
        showMark: ({ value }) => {
          return value !== 0;
        },
        valueFormatter: formatCurrency,
      },
    ],
    [netWorthReport, seriesColours, stackSwitch],
  );

  const currentMonth = netWorthReport.months.at(-1);

  const addTransaction = useCallback(() => {
    let newRow = {
      netWorthID: nextNetWorthTransactionIDRef.current--,
      netWorthAmt: "",
      netWorthCatID: "",
      netWorthDate: DateTime.now(),
      netWorthMemo: "",
      newRow: true,
    };
    apiRef.current.setSortModel([{ field: "netWorthDate", sort: "desc" }]);
    apiRef.current.updateRows([newRow]);
    apiRef.current.startRowEditMode({
      id: newRow.netWorthID,
      fieldToFocus: "netWorthAmt",
    });
  }, [apiRef]);

  // Errors thrown here keep the row in edit mode and appear in the snackbar
  // (StripedDataGrid's onProcessRowUpdateError)
  const updateTransaction = useCallback(
    async (updatedRow) => {
      if (!updatedRow.netWorthDate) throw new Error("Choose a date.");
      if (
        updatedRow.netWorthAmt === null ||
        updatedRow.netWorthAmt === "" ||
        !Number.isFinite(Number(updatedRow.netWorthAmt))
      )
        throw new Error("Enter the amount as a number.");
      if (!updatedRow.netWorthCatID)
        throw new Error("Choose an asset or liability for this entry.");

      const temporaryID = updatedRow.netWorthID;
      const response = await saveEntry(updatedRow, {
        method: updatedRow.newRow ? "POST" : "PATCH",
        keepID: !updatedRow.newRow,
      });

      if (updatedRow.newRow) {
        updatedRow.newRow = false;
        apiRef.current.updateRows([
          { netWorthID: temporaryID, _action: "delete" },
        ]);
        updatedRow.netWorthID = response.insertId;
        // The saved row must be in the grid under its new ID before the
        // history records it, which checks that the row exists
        apiRef.current.updateRows([updatedRow]);
      }
      revalidate();
      return updatedRow;
    },
    [apiRef, revalidate],
  );

  // The dialog's save: signs the amount by the item's type, as the grid does,
  // and sends nothing (returning `original`) when that changes nothing. The
  // dialog puts the returned row in the grid and records the undo step.
  const saveDialogRow = useCallback(
    async (row, original) => {
      const signedRow = signRowAmount(row, netWorthCategoryMap);
      if (original && JSON.stringify(signedRow) === JSON.stringify(original))
        return original;
      const isNew = Boolean(row.newRow);
      const response = await saveEntry(signedRow, {
        method: isNew ? "POST" : "PATCH",
        keepID: !isNew,
      });
      // A saved row keeps newRow (false), so it has the "new row" tint
      return isNew
        ? { ...signedRow, netWorthID: response.insertId, newRow: false }
        : signedRow;
    },
    [netWorthCategoryMap],
  );

  // Saves an entry made outside the grid and its dialog (a loan's check)
  const addEntry = async (row) => {
    const saved = await saveDialogRow(row);
    apiRef.current.updateRows([saved]);
    history.recordSave(saved, { newRow: true });
    revalidate();
  };

  const deleteTransaction = useCallback(
    async (row) => {
      try {
        if (!row.newRow) await deleteEntry(row);

        history.recordDelete(row);
        apiRef.current.updateRows([
          { netWorthID: row.netWorthID, _action: "delete" },
        ]);
        revalidate();
      } catch (error) {
        console.warn(error);
      }
    },
    [apiRef, history, revalidate],
  );

  const openSettings = useCallback(
    () => setSettingsOpen(true),
    [setSettingsOpen],
  );
  const closeSettings = useCallback(
    () => setSettingsOpen(false),
    [setSettingsOpen],
  );

  const columns = useMemo(
    () => [
      {
        field: "netWorthDate",
        headerName: "Date",
        ...dateColumn,
      },
      {
        field: "netWorthAmt",
        headerName: "Amount",
        ...currencyColumn,
        width: 160,
        // An amount is a balance, so 0 is valid (sold or paid off); problems
        // are reported when the row is saved
        preProcessEditCellProps: undefined,
      },
      {
        field: "netWorthCatID",
        headerName: "Item",
        width: 170,
        editable: true,
        type: "singleSelect",
        getOptionValue: (value) => value?.netWorthCatID || "",
        getOptionLabel: (value) => value.netWorthCatName,
        valueOptions: netWorthCategories,
        renderEditCell: (params) => <NetWorthEditCell {...params} />,
      },
      {
        field: "netWorthMemo",
        headerName: "Memo",
        width: 180,
        editable: true,
      },
      {
        field: "Actions",
        type: "actions",
        width: 45,
        renderCell: (params) => params.row.portfolioAccountID != null ? (
          <LockOutlined fontSize="small" titleAccess="From Portfolio" />
        ) : (
          <GridActionsCell {...params}>
            <GridActionsCellItem
              icon={<Delete />}
              label="Delete"
              onClick={() => {
                deleteTransaction(params.row);
              }}
            />
          </GridActionsCell>
        ),
      },
    ],
    [netWorthCategories, deleteTransaction],
  );

  const onAddInDialog = useCallback(() => setDialogRow(null), [setDialogRow]);
  const gridSlotProps = useMemo(
    () => ({
      // The getting-started tours point at the table (tours.js)
      root: { "data-tour": "net-worth-table" },
      toolbar: {
        addTransaction,
        openSettings,
        isListView,
        onAddInDialog,
      },
    }),
    [addTransaction, openSettings, isListView, onAddInDialog],
  );

  const processRowUpdate = useCallback(
    (editedRow, originalRow) => {
      // The date editor hands over a DateTime and the API a plain date; use
      // the plain date so that an untouched date isn't a change
      const updatedRow = DateTime.isDateTime(editedRow.netWorthDate)
        ? { ...editedRow, netWorthDate: editedRow.netWorthDate.toISODate() }
        : editedRow;
      const original = JSON.stringify(originalRow);
      if (JSON.stringify(updatedRow) === original) return originalRow;

      // The API signs the amount by the item's type, whichever sign was
      // typed. Do the same here, so the row shows what was saved straight
      // away, and typing 8000 on a -8000 liability saves nothing.
      const signedRow = signRowAmount(updatedRow, netWorthCategoryMap);
      if (JSON.stringify(signedRow) === original) return originalRow;

      return updateTransaction(signedRow).then((savedRow) => {
        history.recordSave(savedRow, originalRow);
        return savedRow;
      });
    },
    [history, netWorthCategoryMap, updateTransaction],
  );

  const changeLegend = (checked) => {
    setLegendSwitch(checked);
    updateSearchParamsNoNavigation("legend", checked ? "true" : "false");
  };
  const changeStack = (checked) => {
    setStackSwitch(checked);
    updateSearchParamsNoNavigation("stack", checked ? undefined : "false");
  };

  return (
    <>
      <Box
        sx={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: { xs: 1, sm: 2 },
        }}
      >
        <Stack
          direction="row"
          data-tour="net-worth-figures"
          sx={{
            flexWrap: { sm: "wrap" },
            columnGap: { xs: 2, sm: 4 },
            rowGap: 1,
            mr: { sm: "auto" },
            width: { xs: "100%", sm: "auto" },
            justifyContent: { xs: "space-between", sm: "flex-start" },
          }}
        >
          <Stat
            label="Net worth"
            value={currentMonth.net}
            colour={getCurrencyColour(currentMonth.net)}
          />
          <Stat
            label="Assets"
            value={currentMonth.assets}
            colour={getCurrencyColour(currentMonth.assets)}
          />
          <Stat
            label="Liabilities"
            value={currentMonth.liabilities}
            colour={getCurrencyColour(currentMonth.liabilities)}
          />
        </Stack>
        {/* The info icon replaces the explanation under the chart on a phone */}
        <Stack
          direction="row"
          sx={{
            width: { xs: "100%", sm: "auto" },
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: { xs: 1, sm: 2 },
          }}
        >
          <Stack direction="row" sx={{ alignItems: "center", gap: 0.5 }}>
            {isSmall && (
              <IconButton
                aria-label="About these figures"
                size="small"
                onClick={(event) => setInfoAnchor(event.currentTarget)}
              >
                <InfoOutlined />
              </IconButton>
            )}
            <ChartOptions
              legend={legendSwitch}
              stack={stackSwitch}
              onLegendChange={changeLegend}
              onStackChange={changeStack}
            />
          </Stack>
          <MonthSelector />
        </Stack>
      </Box>
      <Popover
        open={infoAnchor !== null}
        anchorEl={infoAnchor}
        onClose={() => setInfoAnchor(null)}
        slotProps={{ paper: { sx: { maxWidth: 320, p: 2 } } }}
      >
        <Typography variant="body2">{explanation}</Typography>
      </Popover>
      {/* The getting-started tours point at the chart (tours.js) */}
      <Box data-tour="net-worth-chart">
        <ChartsDataProvider
          dataset={dataset}
          hiddenItems={hiddenItems}
          height={isSmall ? smallChartHeight : chartHeight}
          xAxis={xAxis}
          yAxis={chartYAxis}
          series={series}
          brushConfig={{ enabled: true }}
        >
          <ChartsWrapper
            legendDirection={isSmall ? "horizontal" : "vertical"}
            legendPosition={
              isSmall
                ? { horizontal: "center", vertical: "bottom" }
                : { horizontal: "end", vertical: "top" }
            }
            hideLegend={!legendSwitch}
          >
            {/* hideLegend only changes the layout; the legend must also go */}
            {legendSwitch && (
              <ChartsLegend
                direction={isSmall ? "horizontal" : "vertical"}
                onItemClick={handleLegendItemClick}
              />
            )}
            <ChartsSurface>
              <BarPlot />
              <LinePlot />
              <MarkPlot />
              <ChartsXAxis label="Month" position="bottom" axisId="months" />
              <ChartsYAxis position="left" axisId="dollars" />
              <ChartsTooltip trigger="item" />
              <ChartsAxisHighlight x="band" />
              <ChartsBrushOverlay />
              <NetWorthBrush months={brushMonths} />
              <ChartsReferenceLine
                y={0}
                lineStyle={{ stroke: theme.palette.grey[700] }}
              />
            </ChartsSurface>
          </ChartsWrapper>
        </ChartsDataProvider>
      </Box>
      {!isSmall && (
        <Typography variant="body2" sx={{ color: "text.secondary", my: 1 }}>
          {explanation}
        </Typography>
      )}
      <Box
        sx={
          loans.length > 0
            ? {
                display: "flex",
                flexDirection: isWide ? "row-reverse" : "column",
                alignItems: isWide ? "flex-start" : undefined,
                gap: 2,
              }
            : undefined
        }
      >
        {loans.length > 0 && (
          <Box sx={{ width: isWide ? 360 : undefined, flexShrink: 0 }}>
            <Loans
              loans={loans}
              entries={netWorthTransactions}
              addEntry={addEntry}
              onChange={() => revalidate()}
            />
          </Box>
        )}
        <Box sx={{ flex: isWide ? 1 : undefined, minWidth: 0 }}>
          <StripedDataGrid
            layoutId="netWorth"
            apiRef={apiRef}
            rows={tableData}
            columns={columns}
            getRowId={(row) => row.netWorthID}
            isCellEditable={({ row }) => row.portfolioAccountID == null}
            editMode="row"
            autoPageSize
            disableRowSelectionOnClick
            showToolbar
            slots={gridSlots}
            slotProps={gridSlotProps}
            initialState={gridInitialState}
            {...listViewProps}
            {...assistantGridProps}
            processRowUpdate={processRowUpdate}
          />
        </Box>
      </Box>
      {dialogRow !== undefined && (
        <NetWorthEditDialog
          row={dialogRow}
          apiRef={apiRef}
          history={history}
          saveRow={saveDialogRow}
          deleteRow={deleteTransaction}
          onChange={() => revalidate()}
          onClose={() => setDialogRow(undefined)}
        />
      )}
      <NetWorthSettings open={settingsOpen} onClose={closeSettings} />
    </>
  );
}
