import { useLoaderData } from "react-router-dom";
import {
  BarPlot,
  LinePlot,
  ChartsXAxis,
  ChartsYAxis,
  ResponsiveChartContainer,
  ChartsReferenceLine,
  ChartsTooltip,
  BarChart,
} from "@mui/x-charts";
import { currencyFormatterNoCents } from "../../utils/common";
import { ChartsLegend } from "@mui/x-charts/ChartsLegend";
import MonthSelector from "../../Components/MonthSelector";
import { Stack } from "@mui/system";
import { DateTime } from "luxon";

function formatCurrency(value) {
  return currencyFormatterNoCents.format(value);
}

export default function AccountReports() {
  const { paddedAccountActivity, paddedAccountBalance } = useLoaderData();

  return (
    <>
      <Stack direction="row" justifyContent="flex-end" spacing={1}>
        <MonthSelector />
      </Stack>
      <ResponsiveChartContainer
        dataset={paddedAccountActivity}
        minWidth={400}
        height={500} //TODO: make this responsive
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
          {
            type: "bar",
            dataKey: "income",
            stack: "A",
            label: "Income",
            color: "green",
            valueFormatter: formatCurrency,
          },
          {
            type: "bar",
            dataKey: "expenses",
            label: "Expenses",
            stack: "A",
            color: "red",
            valueFormatter: formatCurrency,
          },
          {
            type: "line",
            label: "Net",
            color: "yellow",
            valueFormatter: formatCurrency,
            data: paddedAccountActivity.map((month) =>
              month.income || month.expenses
                ? month.income + month.expenses
                : null
            ),
          },
        ]}
      >
        <BarPlot />
        <LinePlot />

        <ChartsXAxis label="Month" position="bottom" axisId="months" />
        <ChartsYAxis position="left" axisId="dollars" />
        <ChartsTooltip />
        <ChartsLegend />
        <ChartsReferenceLine y={0} />
      </ResponsiveChartContainer>
      <BarChart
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
        dataset={paddedAccountBalance}
        series={[
          {
            type: "bar",
            dataKey: "1",
            label: "Spending",
            valueFormatter: formatCurrency,
          },
          {
            type: "bar",
            dataKey: "2",
            label: "Savings",
            valueFormatter: formatCurrency,
          },
          {
            type: "bar",
            dataKey: "3",
            label: "Cash",
            valueFormatter: formatCurrency,
          },
        ]}
        minWidth={500}
        height={500}
      />
    </>
  );
}
