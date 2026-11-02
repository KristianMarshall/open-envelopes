import { useLoaderData, useRevalidator } from "react-router";
import {
  Box,
  Button,
  FormControlLabel,
  IconButton,
  Popover,
  Stack,
  Switch,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import {
  GridActionsCell,
  GridActionsCellItem,
  Toolbar,
  ToolbarButton,
  useGridApiRef,
} from "#mui-x/dataGrid";
import { Add, Delete, InfoOutlined, Settings } from "@mui/icons-material";
import { useCallback, useMemo, useRef, useState } from "react";
import { DateTime } from "luxon";
import MonthSelector from "../../Components/MonthSelector";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { dateColumn, currencyColumn } from "../../Components/CustomColumns";
import { NetWorthEditCell } from "../../Components/CustomEditCells";
import { fetchWrapper } from "../../utils/api";
import NetWorthSettings from "./NetWorthSettings";
import {
  BarPlot,
  ChartsAxisHighlight,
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
  compactCurrencyFormatter,
  currencyFormatter,
  currencyFormatterNoCents,
  getCurrencyColour,
  updateSearchParamsNoNavigation,
} from "../../utils/common";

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

const formatCurrency = (value) => currencyFormatterNoCents.format(value);

const yAxis = [
  {
    id: "dollars",
    scaleType: "linear",
    valueFormatter: compactCurrencyFormatter,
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

function TableToolbar({ addTransaction, openSettings }) {
  const theme = useTheme();
  // Icon-only buttons on a phone; the label stays as the accessible name
  const iconOnly = useMediaQuery(theme.breakpoints.down("sm"));

  const renderButton = (label, icon, action) => (props) =>
    iconOnly ? (
      <Tooltip title={label}>
        <IconButton
          {...props}
          color="primary"
          aria-label={label}
          onClick={(event) => {
            props.onClick?.(event);
            action();
          }}
        >
          {icon}
        </IconButton>
      </Tooltip>
    ) : (
      <Button
        {...props}
        startIcon={icon}
        onClick={(event) => {
          props.onClick?.(event);
          action();
        }}
      >
        {label}
      </Button>
    );

  return (
    <Toolbar sx={{ justifyContent: "flex-end", gap: { xs: 0.5, sm: 2 } }}>
      <ToolbarButton
        render={renderButton("Settings", <Settings />, openSettings)}
      />
      <ToolbarButton
        render={renderButton("Add entry", <Add />, addTransaction)}
      />
    </Toolbar>
  );
}

const gridSlots = { toolbar: TableToolbar };

function Stat({ label, value, colour }) {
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
        {currencyFormatter.format(value)}
      </Typography>
    </Box>
  );
}

export default function NetWorth() {
  const searchParams = new URL(window.location.href).searchParams;
  const { revalidate } = useRevalidator();
  const theme = useTheme();
  const isSmall = useMediaQuery(theme.breakpoints.down("sm"));
  const [infoAnchor, setInfoAnchor] = useState(null);
  const {
    netWorthTransactions = [],
    netWorthCategories = [],
    netWorthCategoryMap,
    accounts = [],
    netWorthReport,
  } = useLoaderData();
  const apiRef = useGridApiRef();
  const nextNetWorthTransactionIDRef = useRef(0);
  const [newRows, setNewRows] = useState([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [legendSwitch, setLegendSwitch] = useState(
    searchParams.get("legend") !== null
      ? searchParams.get("legend") !== "false"
      : !isSmall,
  );
  const [stackSwitch, setStackSwitch] = useState(
    searchParams.get("stack") !== null
      ? searchParams.get("stack") !== "false"
      : true,
  );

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
          Object.entries(month.values).map(([key, value]) => [
            key,
            value ?? 0,
          ]),
        ),
      })),
    [netWorthReport, isSmall],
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
        dataKey: item.key,
        stack: stackSwitch ? "A" : item.key,
        label: item.name,
        color: seriesColours[item.key],
        valueFormatter: formatCurrency,
        highlightScope,
      })),
      {
        type: "line",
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
    setNewRows((rows) => [...rows, newRow]);
  }, [apiRef, setNewRows]);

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
      const response = await fetchWrapper({
        method: updatedRow.newRow ? "POST" : "PATCH",
        url: "networth",
        body: {
          ...updatedRow,
          // The API wants a plain date; a DateTime would be sent as a
          // timestamp with an offset and could land on the wrong day
          netWorthDate:
            updatedRow.netWorthDate instanceof DateTime
              ? updatedRow.netWorthDate.toISODate()
              : updatedRow.netWorthDate,
          netWorthID: updatedRow.newRow ? undefined : updatedRow.netWorthID,
          newRow: undefined,
        },
      });

      if (updatedRow.newRow) {
        updatedRow.newRow = false;
        setNewRows((rows) =>
          rows.filter((row) => row.netWorthID !== temporaryID),
        );
        apiRef.current.updateRows([
          { netWorthID: temporaryID, _action: "delete" },
        ]);
        updatedRow.netWorthID = response.insertId;
      }
      revalidate();
      return updatedRow;
    },
    [apiRef, revalidate, setNewRows],
  );

  const deleteTransaction = useCallback(
    async (row) => {
      try {
        if (!row.newRow)
          await fetchWrapper({
            method: "DELETE",
            url: "networth",
            body: { id: row.netWorthID },
          });
        else
          setNewRows((rows) =>
            rows.filter((newRow) => newRow.netWorthID !== row.netWorthID),
          );

        apiRef.current.updateRows([
          { netWorthID: row.netWorthID, _action: "delete" },
        ]);
        revalidate();
      } catch (error) {
        console.warn(error);
      }
    },
    [apiRef, revalidate, setNewRows],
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
        renderCell: (params) => (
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

  const rows = useMemo(
    () => [...netWorthTransactions, ...newRows],
    [netWorthTransactions, newRows],
  );

  const gridSlotProps = useMemo(
    () => ({ toolbar: { addTransaction, openSettings } }),
    [addTransaction, openSettings],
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

      return updateTransaction(signedRow);
    },
    [netWorthCategoryMap, updateTransaction],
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
        {isSmall ? (
          <Stack
            direction="row"
            sx={{
              width: "100%",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <Stack direction="row" sx={{ alignItems: "center", gap: 0.5 }}>
              <IconButton
                aria-label="About these figures"
                size="small"
                onClick={(event) => setInfoAnchor(event.currentTarget)}
              >
                <InfoOutlined />
              </IconButton>
              <ToggleButtonGroup
                size="small"
                color="primary"
                aria-label="Chart options"
                value={[
                  ...(legendSwitch ? ["legend"] : []),
                  ...(stackSwitch ? ["stack"] : []),
                ]}
                onChange={(_event, chosen) => {
                  if (chosen.includes("legend") !== legendSwitch)
                    changeLegend(!legendSwitch);
                  if (chosen.includes("stack") !== stackSwitch)
                    changeStack(!stackSwitch);
                }}
              >
                <ToggleButton value="legend">Legend</ToggleButton>
                <ToggleButton value="stack">Stack</ToggleButton>
              </ToggleButtonGroup>
            </Stack>
            <MonthSelector />
          </Stack>
        ) : (
          <>
            {/* alignItems stops the labels stretching to the full width,
                which made clicks anywhere along the top toggle the switches */}
            <Stack direction="column" sx={{ alignItems: "flex-start" }}>
              <FormControlLabel
                sx={{ marginRight: "unset" }}
                control={
                  <Switch
                    checked={legendSwitch}
                    onChange={(e) => changeLegend(e.target.checked)}
                  />
                }
                label="Legend"
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={stackSwitch}
                    onChange={(e) => changeStack(e.target.checked)}
                  />
                }
                label="Stack"
              />
            </Stack>
            <MonthSelector />
          </>
        )}
      </Box>
      <Popover
        open={infoAnchor !== null}
        anchorEl={infoAnchor}
        onClose={() => setInfoAnchor(null)}
        slotProps={{ paper: { sx: { maxWidth: 320, p: 2 } } }}
      >
        <Typography variant="body2">{explanation}</Typography>
      </Popover>
      <ChartsDataProvider
        dataset={dataset}
        height={isSmall ? smallChartHeight : chartHeight}
        xAxis={xAxis}
        yAxis={yAxis}
        series={series}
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
            <ChartsLegend direction={isSmall ? "horizontal" : "vertical"} />
          )}
          <ChartsSurface>
            {/* The surface-coloured outline separates stacked segments of
                the same hue */}
            <BarPlot
              slotProps={{
                bar: {
                  stroke: theme.palette.background.default,
                  strokeWidth: 1,
                },
              }}
            />
            <LinePlot />
            <MarkPlot />
            <ChartsXAxis label="Month" position="bottom" axisId="months" />
            <ChartsYAxis position="left" axisId="dollars" />
            <ChartsTooltip trigger="item" />
            <ChartsAxisHighlight x="band" />
            <ChartsReferenceLine
              y={0}
              lineStyle={{ stroke: theme.palette.grey[700] }}
            />
          </ChartsSurface>
        </ChartsWrapper>
      </ChartsDataProvider>
      {!isSmall && (
        <Typography variant="body2" sx={{ color: "text.secondary", my: 1 }}>
          {explanation}
        </Typography>
      )}
      <StripedDataGrid
        apiRef={apiRef}
        rows={rows}
        columns={columns}
        getRowId={(row) => row.netWorthID}
        density="compact"
        editMode="row"
        autoPageSize
        disableRowSelectionOnClick
        showToolbar
        slots={gridSlots}
        slotProps={gridSlotProps}
        initialState={gridInitialState}
        processRowUpdate={processRowUpdate}
      />
      <NetWorthSettings open={settingsOpen} onClose={closeSettings} />
    </>
  );
}
