import { useLoaderData, useRevalidator } from "react-router";
import {
  Box,
  Button,
  FormControlLabel,
  Stack,
  Switch,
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
import { useRef, useState } from "react";
import { DateTime } from "luxon";
import MonthSelector from "../../Components/MonthSelector";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { dateColumn, currencyColumn } from "../../Components/CustomColumns";
import { NetWorthEditCell } from "../../Components/CustomEditCells";
import { fetchWrapper } from "../../utils/api";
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
  currencyFormatterNoCents,
  updateSearchParamsNoNavigation,
} from "../../utils/common";

// const maxPageWidth = 1500;

const colourPalette = {
  income: [
    // "#00441b",
    "#006d2c",
    "#238b45",
    "#41ab5d",
    "#74c476",
    "#a1d99b",
    "#c7e9c0",
    "#e5f5e0",
    "#f7fcf5",
  ],
  expenses: [
    // "#67000d",
    "#a50f15",
    "#cb181d",
    "#ef3b2c",
    "#fb6a4a",
    "#fc9272",
    "#fcbba1",
    "#fee0d2",
    "#fff5f0",
  ],
};

const highlightScope = {
  highlighted: "series",
  faded: "global",
};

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
            Transaction
          </Button>
        )}
      />
    </Toolbar>
  );
}

function formatCurrency(value) {
  return currencyFormatterNoCents.format(value);
}

export default function NetWorth() {
  const searchParams = new URL(window.location.href).searchParams;
  let revalidator = useRevalidator();
  const theme = useTheme();
  const {
    netWorthTransactions = [],
    netWorthCategories = [],
    paddedNetWorthReport,
  } = useLoaderData();
  const apiRef = useGridApiRef();
  const nextNetWorthTransactionIDRef = useRef(0);
  const [newRows, setNewRows] = useState([]);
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

  const sanitizedNetWorthReport = (paddedNetWorthReport || []).map((row) => {
    const sanitizedRow = Object.fromEntries(
      Object.entries(row).map(([key, value]) => {
        if (key === "date") return [key, value];
        if (value === null || value === undefined) return [key, 0];
        if (typeof value === "number" && !Number.isFinite(value))
          return [key, 0];
        return [key, value];
      }),
    );
    // The report's own netWorth_<id> is null whenever a category has only
    // assets or only debts, so sum the assets and debts directly
    sanitizedRow.netWorth = Object.entries(sanitizedRow).reduce(
      (total, [key, value]) =>
        key.startsWith("assets_") || key.startsWith("debts_")
          ? total + value
          : total,
      0,
    );
    return sanitizedRow;
  });

  function addTransaction() {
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
    setNewRows([...newRows, newRow]);
  }

  async function updateTransaction(updatedRow) {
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
      setNewRows(
        newRows.filter((row) => row.netWorthID !== updatedRow.netWorthID),
      );
      apiRef.current.updateRows([
        { netWorthID: updatedRow.netWorthID, _action: "delete" },
      ]);
      updatedRow.netWorthID = response.insertId;
    }
    revalidator.revalidate();
    return updatedRow;
  }

  async function deleteTransaction(row) {
    try {
      if (!row.newRow)
        await fetchWrapper({
          method: "DELETE",
          url: "networth",
          body: { id: row.netWorthID },
        });
      else
        setNewRows(
          newRows.filter((newRow) => newRow.netWorthID !== row.netWorthID),
        );

      apiRef.current.updateRows([
        { netWorthID: row.netWorthID, _action: "delete" },
      ]);
      revalidator.revalidate();
    } catch (error) {
      console.warn(error);
    }
  }

  const columns = [
    {
      field: "netWorthDate",
      headerName: "Date",
      ...dateColumn,
    },
    {
      field: "netWorthAmt",
      headerName: "Amount",
      ...currencyColumn,
    },
    {
      field: "netWorthCatID",
      headerName: "Net Worth Category",
      width: 150,
      editable: true,
      type: "singleSelect",
      getOptionValue: (value) => value?.netWorthCatID || "",
      getOptionLabel: (value) => value.netWorthCatName,
      valueOptions: netWorthCategories,
      renderEditCell: (params) => <NetWorthEditCell {...params} />,
      preProcessEditCellProps: (params) => {
        const hasError = params.props.value === "";
        return { ...params.props, error: hasError };
      },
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
          ,
        </GridActionsCell>
      ),
    },
  ];

  return (
    <>
      <Box
        sx={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "flex-end",
          alignItems: "center",
          gap: 2,
        }}
      >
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
        dataset={sanitizedNetWorthReport}
        height={400} //TODO: make this responsive
        xAxis={[
          {
            id: "months",
            data: sanitizedNetWorthReport.map((row) => row.date),
            scaleType: "band",
            valueFormatter: (value) => value.toFormat("LLL yyyy"),
            height: 56,
          },
        ]}
        yAxis={[
          {
            id: "dollars",
            scaleType: "linear",
            valueFormatter: formatCurrency,
            width: 80,
          },
        ]}
        series={[
          ...netWorthCategories
            .filter((cat) => ["none", "asset"].includes(cat.netWorthCatType))
            .map((category, index) => ({
              type: "bar",
              dataKey: `assets_${category.netWorthCatID}`,
              stack: stackSwitch ? "A" : category.netWorthCatID,
              label: `${category.netWorthCatName} Asset`,
              color: colourPalette.income[index],
              valueFormatter: formatCurrency,
              highlightScope,
            })),
          ...netWorthCategories
            .filter((cat) => ["none", "debt"].includes(cat.netWorthCatType))
            .map((category, index) => ({
              type: "bar",
              dataKey: `debts_${category.netWorthCatID}`,
              stack: stackSwitch ? "A" : category.netWorthCatID,
              label: `${category.netWorthCatName} Debt`,
              color: colourPalette.expenses[index],
              valueFormatter: formatCurrency,
              highlightScope,
            })),
          {
            type: "line",
            label: "Net",
            dataKey: "netWorth",
            color: "#F0A202",
            showMark: ({ value }) => {
              return value !== 0;
            },
            valueFormatter: formatCurrency,
          },
        ]}
      >
        <ChartsWrapper
          legendDirection="vertical"
          legendPosition={{ horizontal: "end", vertical: "top" }}
          hideLegend={!legendSwitch}
        >
          <ChartsLegend direction="vertical" />
          <ChartsSurface>
            <BarPlot />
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
      <StripedDataGrid
        apiRef={apiRef}
        rows={[...netWorthTransactions, ...newRows]}
        columns={columns}
        getRowId={(row) => row.netWorthID}
        density="compact"
        editMode="row"
        autoPageSize
        disableRowSelectionOnClick
        showToolbar
        slots={{ toolbar: TableToolbar }}
        slotProps={{ toolbar: { addTransaction } }}
        initialState={{
          sorting: {
            sortModel: [{ field: "netWorthDate", sort: "desc" }],
          },
          columns: {
            columnVisibilityModel: {
              newRow: false,
            },
          },
        }}
        processRowUpdate={(updatedRow, originalRow) => {
          if (JSON.stringify(updatedRow) !== JSON.stringify(originalRow)) {
            return updateTransaction(updatedRow);
          } else return originalRow;
        }}
      />
    </>
  );
}
