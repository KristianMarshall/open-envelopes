import { useLoaderData } from "react-router-dom";
import { fetchWrapper } from "../../utils/api";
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
import MonthSelector from "../../Components/Common/MonthSelector";
import { Box, Container, Stack } from "@mui/system";

export async function loader({ request }) {
  const monthDelta = new URL(request.url).searchParams.get("monthDelta");

  const { dates, accountReports } = await fetchWrapper({
    url: "reports/account",
    searchParams: { monthDelta },
  });

  return { dates, accountReports, monthDelta };
}

function formatCurrency(value) {
  return currencyFormatterNoCents.format(value);
}

export default function AccountReports() {
  const { accountReports } = useLoaderData();

  return (
    <>
      <Stack direction="row" justifyContent="flex-end" spacing={1}>
        <MonthSelector />
      </Stack>
      <ResponsiveChartContainer
        dataset={accountReports}
        minWidth={400}
        height={500} //TODO: make this responsive
        xAxis={[
          {
            id: "months",
            dataKey: "month",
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
            dataKey: "Income",
            stack: "A",
            label: "Income",
            color: "green",
            valueFormatter: formatCurrency,
          },
          {
            type: "bar",
            dataKey: "Expenses",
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
            data: accountReports.map((month) =>
              month.Income || month.Expenses
                ? month.Income + month.Expenses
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
