import { useLoaderData, useSearchParams } from "react-router-dom";
import {
  BarPlot,
  LinePlot,
  ChartsXAxis,
  ChartsYAxis,
  ResponsiveChartContainer,
  ChartsReferenceLine,
  ChartsTooltip,
  ChartsAxisHighlight,
  mangoFusionPalette,
  MarkPlot,
} from "@mui/x-charts";
import {
  currencyFormatterNoCents,
  updateSearchParamsNoNavigation,
} from "../../utils/common";
import { ChartsLegend } from "@mui/x-charts/ChartsLegend";
import MonthSelector from "../../Components/MonthSelector";
import { Stack, useTheme } from "@mui/system";
import { DateTime } from "luxon";
import Grid from "@mui/material/Unstable_Grid2";
import {
  Checkbox,
  FormControl,
  FormControlLabel,
  InputLabel,
  ListItemText,
  MenuItem,
  OutlinedInput,
  Select,
  Switch,
  useMediaQuery,
} from "@mui/material";
import { useEffect, useState } from "react";

const maxPageWidth = 1500;

const colourPallette = {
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

const legendSettings = {
  direction: "column",
  position: {
    horizontal: "right",
    vertical: "top",
  },
  slotProps: {
    legend: {
      itemMarkWidth: 20,
      itemMarkHeight: 6,
      markGap: 10,
    },
  },
};

function formatCurrency(value) {
  return currencyFormatterNoCents.format(value);
}

export default function AccountReports() {
  const theme = useTheme();
  const [searchParams] = useSearchParams();
  const { paddedAccountActivity, paddedAccountBalance, accounts, accountMap } =
    useLoaderData();
  const isLargerThanMd = useMediaQuery(theme.breakpoints.up("md"));

  const urlFilterAccounts = searchParams
    .get("accounts")
    ?.split(",")
    ?.map(Number);

  const [accountSelect, setAccountSelect] = useState(
    urlFilterAccounts || accounts.map((a) => a.accountID)
  );
  const [filteredAccounts, setFilteredAccounts] = useState([]);
  const [stackSwitch, setStackSwitch] = useState(
    searchParams.get("stack") === "true"
  );
  const [legendSwitch, setLegendSwitch] = useState(
    searchParams.get("legend") !== null
      ? searchParams.get("legend") !== "false"
      : isLargerThanMd
  );

  useEffect(() => {
    let newFilteredAccounts;
    if (accountSelect.length !== 0)
      newFilteredAccounts = accounts.filter((account) =>
        accountSelect.includes(account.accountID)
      );
    else newFilteredAccounts = accounts;

    setFilteredAccounts(newFilteredAccounts);
  }, [accountSelect, accounts]);

  return (
    <Grid container justifyContent="center">
      <Grid
        item
        xs={12}
        justifyContent="flex-end"
        alignItems="center"
        gap={2}
        sx={{ display: "flex", flexWrap: "wrap" }}
        maxWidth={{ xs: maxPageWidth }}
      >
        <FormControl variant="outlined" sx={{ minWidth: 225 }}>
          <InputLabel id="account-select-label">Filter Accounts</InputLabel>
          <Select
            labelId="account-select-label"
            id="account-select"
            multiple
            autoWidth
            value={accountSelect}
            label="Filter Accounts"
            input={<OutlinedInput label="Tag" />}
            renderValue={(selected) =>
              selected.length === accounts.length
                ? "All Accounts"
                : selected
                    .map((accountId) => accountMap[accountId].accountName)
                    .join(", ")
            }
            onChange={(e) => {
              setAccountSelect(e.target.value);

              updateSearchParamsNoNavigation(
                "accounts",
                e.target.value === accounts.length
                  ? undefined
                  : e.target.value.join(",")
              );
            }}
          >
            {accounts.map((account) => (
              <MenuItem key={account.accountID} value={account.accountID}>
                <Checkbox
                  checked={accountSelect.indexOf(account.accountID) > -1}
                />
                <ListItemText primary={account.accountName} />
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        <Stack direction="column">
          <FormControlLabel
            control={
              <Switch
                checked={stackSwitch}
                onChange={(e) => {
                  setStackSwitch(e.target.checked);
                  updateSearchParamsNoNavigation(
                    "stack",
                    e.target.checked ? true : undefined
                  );
                }}
              />
            }
            label="Stack"
          />

          <FormControlLabel
            sx={{ marginRight: "unset" }}
            control={
              <Switch
                checked={legendSwitch}
                onChange={(e) => {
                  setLegendSwitch(e.target.checked);
                  updateSearchParamsNoNavigation(
                    "legend",
                    e.target.checked ? "true" : "false"
                  );
                }}
              />
            }
            label="Legend"
          />
        </Stack>

        <MonthSelector />
      </Grid>
      {
        <Grid item xs={12} maxWidth={{ xs: maxPageWidth }}>
          <ResponsiveChartContainer
            margin={{ right: legendSwitch ? 250 : 0 }}
            dataset={paddedAccountActivity}
            height={400} //TODO: make this responsive
            xAxis={[
              {
                id: "months",
                dataKey: "date",
                scaleType: "band",
                valueFormatter: (value) => value.toFormat("LLL yyyy"),
              },
            ]}
            yAxis={[
              {
                id: "dollars",
                scaleType: "linear",
                valueFormatter: formatCurrency,
              },
            ]}
            series={[
              ...filteredAccounts.map((account, index) => ({
                type: "bar",
                dataKey: `income_${account.accountID}`,
                stack: stackSwitch ? "A" : account.accountID,
                label: `${account.accountName} Income`,
                color: colourPallette.income[index],
                valueFormatter: formatCurrency,
                highlightScope,
              })),
              ...filteredAccounts.map((account, index) => ({
                type: "bar",
                dataKey: `expenses_${account.accountID}`,
                stack: stackSwitch ? "A" : account.accountID,
                label: `${account.accountName} Expenses`,
                color: colourPallette.expenses[index],
                valueFormatter: formatCurrency,
                highlightScope,
              })),
              ...(accounts.length === accountSelect.length
                ? [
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
                  ]
                : []),
            ]}
          >
            <BarPlot />
            <LinePlot />
            <MarkPlot />
            <ChartsXAxis label="Month" position="bottom" axisId="months" />
            <ChartsYAxis position="left" axisId="dollars" />
            <ChartsTooltip trigger="item" />
            <ChartsAxisHighlight x="band" />
            <ChartsLegend
              {...legendSettings}
              slotProps={{
                legend: {
                  ...legendSettings.slotProps.legend,
                  hidden: !legendSwitch,
                },
              }}
            />
            <ChartsReferenceLine
              y={0}
              lineStyle={{ stroke: theme.palette.grey[700] }}
            />
          </ResponsiveChartContainer>
        </Grid>
      }
      <Grid item xs={12} maxWidth={{ xs: maxPageWidth }}>
        <ResponsiveChartContainer
          margin={{ right: legendSwitch ? 250 : 0 }}
          dataset={paddedAccountBalance}
          colors={mangoFusionPalette}
          height={400} //TODO: make this responsive
          xAxis={[
            {
              id: "months",
              dataKey: "date",
              scaleType: "band",
              valueFormatter: (value) =>
                DateTime.fromISO(value).toFormat("LLL yyyy"),
            },
          ]}
          yAxis={[
            {
              id: "dollars",
              scaleType: "linear",
              valueFormatter: formatCurrency,
            },
          ]}
          series={
            filteredAccounts.map((account) => ({
              type: "bar",
              dataKey: `accountBalance_${account.accountID}`,
              stack: stackSwitch ? "A" : undefined,
              label: account.accountName,
              valueFormatter: formatCurrency,
              highlightScope,
            })) || []
          }
        >
          <BarPlot />
          <ChartsXAxis label="Month" position="bottom" axisId="months" />
          <ChartsYAxis position="left" axisId="dollars" />
          <ChartsTooltip />
          <ChartsAxisHighlight x="band" />
          <ChartsLegend
            {...legendSettings}
            slotProps={{
              legend: {
                ...legendSettings.slotProps.legend,
                padding: { right: 85 },
                hidden: !legendSwitch,
              },
            }}
          />
          <ChartsReferenceLine
            y={0}
            lineStyle={{ stroke: theme.palette.grey[700] }}
          />
        </ResponsiveChartContainer>
      </Grid>
    </Grid>
  );
}
