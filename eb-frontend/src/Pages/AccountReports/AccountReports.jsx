import { useLoaderData } from "react-router-dom";
import {
  BarPlot,
  LinePlot,
  ChartsXAxis,
  ChartsYAxis,
  ResponsiveChartContainer,
  ChartsReferenceLine,
  ChartsTooltip,
  ChartsAxisHighlight,
} from "@mui/x-charts";
import { currencyFormatterNoCents } from "../../utils/common";
import { ChartsLegend } from "@mui/x-charts/ChartsLegend";
import MonthSelector from "../../Components/MonthSelector";
import { Stack, useTheme } from "@mui/system";
import { DateTime } from "luxon";
import Grid from "@mui/material/Unstable_Grid2";
import {
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Select,
  Switch,
} from "@mui/material";
import { useState } from "react";

const maxPageWidth = 1200;

function formatCurrency(value) {
  return currencyFormatterNoCents.format(value);
}

export default function AccountReports() {
  const theme = useTheme();
  const { paddedAccountActivity, paddedAccountBalance, accounts, stack } =
    useLoaderData();

  const [accountSelect, setAccountSelect] = useState("");
  const [stackSwitch, setStackSwitch] = useState(stack);

  return (
    <Grid container justifyContent="center">
      <Grid
        item
        xs={12}
        justifyContent="flex-end"
        alignItems="flex-end"
        gap={2}
        sx={{ display: "flex" }}
        maxWidth={{ xs: maxPageWidth }}
      >
        <Stack direction="row" sx={{ height: "80%" }}>
          <FormControlLabel
            control={
              <Switch
                checked={stackSwitch}
                onChange={(e) => setStackSwitch(e.target.checked)}
              />
            }
            label="Stack"
          />
        </Stack>
        <FormControl variant="outlined" sx={{ minWidth: 175 }}>
          <InputLabel id="account-select-label">Account</InputLabel>
          <Select
            labelId="account-select-label"
            id="account-select"
            value={accountSelect}
            label="Account"
            onChange={(e) => setAccountSelect(e.target.value)}
          >
            <MenuItem value="">All Accounts</MenuItem>
            {accounts.map((account) => (
              <MenuItem key={account.accountID} value={account.accountID}>
                {account.accountName}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <MonthSelector />
      </Grid>
      {
        <Grid item xs={12} maxWidth={{ xs: maxPageWidth }}>
          <ResponsiveChartContainer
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
              ...accounts.map((account) => ({
                type: "bar",
                dataKey: `income_${account.accountID}`,
                stack: stackSwitch ? "A" : account.accountID,
                label: `${account.accountName} Income`,
                // color: "green",
                valueFormatter: formatCurrency,
              })),
              ...accounts.map((account) => ({
                type: "bar",
                dataKey: `expenses_${account.accountID}`,
                stack: stackSwitch ? "A" : account.accountID,
                label: `${account.accountName} Expenses`,
                // color: "red",
                valueFormatter: formatCurrency,
              })),
              /* {
                type: "line",
                label: "Net",
                color: "yellow",
                valueFormatter: formatCurrency,
                data: paddedAccountActivity.map((month) =>
                  month.income || month.expenses
                    ? month.income + month.expenses
                    : null
                ),
              }, */
            ]}
          >
            <BarPlot />
            <LinePlot />

            <ChartsXAxis label="Month" position="bottom" axisId="months" />
            <ChartsYAxis position="left" axisId="dollars" />
            <ChartsTooltip />
            <ChartsAxisHighlight x="band" />
            <ChartsLegend />
            <ChartsReferenceLine
              y={0}
              lineStyle={{ stroke: theme.palette.grey[700] }}
            />
          </ResponsiveChartContainer>
        </Grid>
      }
      <Grid item xs={12} maxWidth={{ xs: maxPageWidth }}>
        <ResponsiveChartContainer
          dataset={paddedAccountBalance}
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
            accounts.map((account) => ({
              type: "bar",
              dataKey: `accountBalance_${account.accountID}`,
              stack: stackSwitch ? "A" : undefined,
              label: account.accountName,
              valueFormatter: formatCurrency,
            })) || []
          }
        >
          <BarPlot />
          <ChartsXAxis label="Month" position="bottom" axisId="months" />
          <ChartsYAxis position="left" axisId="dollars" />
          <ChartsTooltip />
          <ChartsAxisHighlight x="band" />
          <ChartsLegend />
          <ChartsReferenceLine
            y={0}
            lineStyle={{ stroke: theme.palette.grey[700] }}
          />
        </ResponsiveChartContainer>
      </Grid>
    </Grid>
  );
}
