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

export async function loader({ request }) {
  const monthDelta = new URL(request.url).searchParams.get("monthDelta");

  const { dates, accountReports } = await fetchWrapper(
    `reports/account${monthDelta ? "?monthDelta=" + monthDelta : ""}`
  );

  return { dates, accountReports, monthDelta };
}

function formatCurrency(value) {
  return currencyFormatterNoCents.format(value);
}

export default function AccountReports() {
  const { accountReports } = useLoaderData();

  return (
    <>
      <MonthSelector />
      <ResponsiveChartContainer
        dataset={accountReports}
        width={675}
        height={400}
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
