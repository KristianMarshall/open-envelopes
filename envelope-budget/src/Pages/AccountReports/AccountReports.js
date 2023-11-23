import { useLoaderData } from "react-router-dom";
import { fetchWrapper } from "../../utils/api";
import { BarChart } from "@mui/x-charts/BarChart";
import { currencyFormatter } from "../../utils/common";

export async function loader() {
  const [dates, accountReports] = await fetchWrapper("reports/account");
  return { dates, accountReports };
}

function formatCurrency(value) {
  return currencyFormatter.format(value);
}

export default function AccountReports() {
  const { accountReports } = useLoaderData();

  return (
    <BarChart
      dataset={accountReports}
      yAxis={[{ dataKey: "month" }]}
      series={[
        {
          dataKey: "Income",
          stack: "A",
          label: "Income",
          color: "green",
          valueFormatter: formatCurrency,
        },
        {
          dataKey: "Expenses",
          label: "Expenses",
          stack: "A",
          color: "red",
          valueFormatter: formatCurrency,
        },
      ]}
      width={600}
      height={350}
    />
  );
}
