import { useLoaderData } from "react-router-dom";
import {
  BarPlot,
  LinePlot,
  ChartsXAxis,
  ChartsYAxis,
  ResponsiveChartContainer,
  ChartsReferenceLine,
  ChartsTooltip,
} from "@mui/x-charts";
import { currencyFormatterNoCents } from "../../utils/common";
import { ChartsLegend } from "@mui/x-charts/ChartsLegend";
import MonthSelector from "../../Components/MonthSelector";
import { Stack } from "@mui/system";

function formatCurrency(value) {
  return currencyFormatterNoCents.format(value);
}

export default function AccountReports() {
  const { accountActivityReport } = useLoaderData();

  return (
    <>
      <Stack direction="row" justifyContent="flex-end" spacing={1}>
        <MonthSelector />
      </Stack>
      <ResponsiveChartContainer
        dataset={accountActivityReport}
        minWidth={400}
        height={500} //TODO: make this responsive
        xAxis={[
          {
            id: "months",
            dataKey: "date",
            scaleType: "band",
            //valueFormatter: (value) => (value + 1).toString(),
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
            data: accountActivityReport.map((month) =>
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
    </>
  );
}
