import { useLoaderData, useRevalidator } from "react-router";
import {
  Box,
  Button,
  FormControlLabel,
  Stack,
  Switch,
  Typography,
  useTheme,
} from "@mui/material";
import {
  GridActionsCell,
  GridActionsCellItem,
  Toolbar,
  ToolbarButton,
  useGridApiRef,
} from "@mui/x-data-grid";
import { Add, Delete, Settings } from "@mui/icons-material";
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
} from "@mui/x-charts";
import {
  currencyFormatter,
  currencyFormatterNoCents,
  dataGridCurrency,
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
    valueFormatter: formatCurrency,
    width: 80,
  },
];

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
  return (
    <Toolbar sx={{ justifyContent: "flex-end", gap: 2 }}>
      <ToolbarButton
        render={(props) => (
          <Button
            {...props}
            startIcon={<Settings />}
            onClick={(event) => {
              props.onClick?.(event);
              openSettings();
            }}
          >
            Settings
          </Button>
        )}
      />
      <ToolbarButton
        render={(props) => (
          <Button
            {...props}
            startIcon={<Add />}
            onClick={(event) => {
              props.onClick?.(event);
              addTransaction();
            }}
          >
            Add entry
          </Button>
        )}
      />
    </Toolbar>
  );
}

const gridSlots = { toolbar: TableToolbar };

function Stat({ label, value, colour }) {
  return (
    <Box role="group" aria-label={label}>
      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        {label}
      </Typography>
      <Typography
        variant="h6"
        component="p"
        sx={{ color: colour, fontWeight: "bold" }}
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
      : true,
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
      netWorthReport.months.map((month) => ({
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
    [netWorthReport],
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
        label: item.type === "liability" ? `${item.name} (owed)` : item.name,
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

  const columns = useMemo(() => {
    const isLiability = (row) =>
      netWorthCategoryMap[row.netWorthCatID]?.netWorthCatType === "liability";

    return [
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
        valueFormatter: (value, row) => {
          const formatted = dataGridCurrency(value);
          return formatted && value !== 0 && isLiability(row)
            ? `${formatted} owed`
            : formatted;
        },
        cellClassName: (params) => {
          if (params.value === null || params.value === 0) return "";
          // What is owed counts against net worth, so it shows as negative
          return (params.value < 0) !== isLiability(params.row)
            ? "negative"
            : "positive";
        },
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
    ];
  }, [netWorthCategories, netWorthCategoryMap, deleteTransaction]);

  const rows = useMemo(
    () => [...netWorthTransactions, ...newRows],
    [netWorthTransactions, newRows],
  );

  const gridSlotProps = useMemo(
    () => ({ toolbar: { addTransaction, openSettings } }),
    [addTransaction, openSettings],
  );

  const processRowUpdate = useCallback(
    (updatedRow, originalRow) => {
      if (JSON.stringify(updatedRow) !== JSON.stringify(originalRow)) {
        return updateTransaction(updatedRow);
      } else return originalRow;
    },
    [updateTransaction],
  );

  return (
    <>
      <Box
        sx={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 2,
        }}
      >
        <Stack
          direction="row"
          sx={{ flexWrap: "wrap", columnGap: 4, rowGap: 1, mr: "auto" }}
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
            value={-currentMonth.liabilities}
            colour={getCurrencyColour(currentMonth.liabilities)}
          />
        </Stack>
        {/* alignItems stops the labels stretching to the full width, which
            made clicks anywhere along the top toggle the switches */}
        <Stack direction="column" sx={{ alignItems: "flex-start" }}>
          <FormControlLabel
            sx={{ marginRight: "unset" }}
            control={
              <Switch
                checked={legendSwitch}
                onChange={(e) => {
                  setLegendSwitch(e.target.checked);
                  updateSearchParamsNoNavigation(
                    "legend",
                    e.target.checked ? "true" : "false",
                  );
                }}
              />
            }
            label="Legend"
          />
          <FormControlLabel
            control={
              <Switch
                checked={stackSwitch}
                onChange={(e) => {
                  setStackSwitch(e.target.checked);
                  updateSearchParamsNoNavigation(
                    "stack",
                    e.target.checked ? undefined : "false",
                  );
                }}
              />
            }
            label="Stack"
          />
        </Stack>
        <MonthSelector />
      </Box>
      <ChartsDataProvider
        dataset={dataset}
        height={400} //TODO: make this responsive
        xAxis={xAxis}
        yAxis={yAxis}
        series={series}
      >
        <ChartsWrapper
          legendDirection="vertical"
          legendPosition={{ horizontal: "end", vertical: "top" }}
          hideLegend={!legendSwitch}
        >
          {/* hideLegend only changes the layout; the legend must also go */}
          {legendSwitch && <ChartsLegend direction="vertical" />}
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
      <Typography variant="body2" sx={{ color: "text.secondary", my: 1 }}>
        Budget accounts are included automatically. Each asset and liability
        keeps the value of its latest entry until you add a newer one, so enter
        0 when something is sold or paid off.
      </Typography>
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
