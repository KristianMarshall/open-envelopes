// Portfolio value history and allocation charts, using the API snapshot.
import { Box, Stack, Typography } from "@mui/material";
import { LineChart, PieChart } from "#mui-x/charts";
import {
  compactCurrencyFormatter,
  currencyFormatter,
  currencyFormatterNoCents,
} from "../../utils/common";

const ACCOUNT_COLOURS = ["#4292c6", "#41ab5d", "#ef8a3c", "#9e6ad3"];
const SLICE_COLOURS = ["#4292c6", "#41ab5d", "#ef8a3c", "#9e6ad3", "#e05d8a", "#d4b13f", "#5bc0be"];
const CASH_COLOUR = "#8c8c8c";
const monthLabel = (date) =>
  new Date(date).toLocaleDateString(undefined, { month: "short", year: "2-digit" });

export function ValueChart({ accounts, history, height }) {
  const dataset = history.map((point) => ({
    ...point,
    date: new Date(`${point.date}T00:00:00`),
  }));
  return (
    <LineChart
      height={height}
      dataset={dataset}
      margin={{ left: 0, right: 8, top: 8, bottom: 0 }}
      xAxis={[{ dataKey: "date", scaleType: "time", valueFormatter: monthLabel, tickNumber: 6 }]}
      yAxis={[{ valueFormatter: compactCurrencyFormatter, width: 56 }]}
      series={accounts.map((account, index) => ({
        dataKey: `account${account.portfolioAccountID}`,
        label: account.portfolioAccountName,
        color: ACCOUNT_COLOURS[index % ACCOUNT_COLOURS.length],
        area: true,
        stack: "total",
        showMark: false,
        curve: "monotoneX",
        valueFormatter: (value) => value == null ? "Unavailable" : currencyFormatter.format(value),
      }))}
      hideLegend={accounts.length < 2}
      slotProps={{ legend: { direction: "horizontal" } }}
    />
  );
}

export function AllocationChart({ holdings, cash, size }) {
  const bySymbol = new Map();
  holdings.forEach((holding) => {
    if (holding.valueCad == null) return;
    const symbol = holding.securitySymbol;
    bySymbol.set(symbol, (bySymbol.get(symbol) ?? 0) + holding.valueCad);
  });
  const slices = [...bySymbol]
    .sort((a, b) => b[1] - a[1])
    .map(([symbol, value], index) => ({
      id: symbol,
      label: symbol,
      value,
      color: SLICE_COLOURS[index % SLICE_COLOURS.length],
    }));
  if (cash != null && cash > 0)
    slices.push({ id: "cash", label: "Cash", value: cash, color: CASH_COLOUR });
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);

  return (
    <Stack direction="row" sx={{ alignItems: "center", gap: 2, flexWrap: "wrap" }}>
      <Box sx={{ position: "relative", width: size, height: size }}>
        <PieChart
          width={size}
          height={size}
          hideLegend
          margin={0}
          series={[{
            data: slices,
            innerRadius: "62%",
            paddingAngle: 1.5,
            cornerRadius: 3,
            highlightScope: { fade: "global", highlight: "item" },
            valueFormatter: (item) => total > 0
              ? `${currencyFormatter.format(item.value)} (${((item.value / total) * 100).toFixed(1)}%)`
              : currencyFormatter.format(item.value),
          }]}
        />
        <Box sx={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", pointerEvents: "none" }}>
          <Typography variant="caption" sx={{ color: "text.secondary" }}>Total</Typography>
          <Typography sx={{ fontWeight: "bold" }}>{currencyFormatterNoCents.format(total)}</Typography>
        </Box>
      </Box>
      <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, minWidth: 150, maxWidth: 260, flex: 1 }}>
        {slices.map((slice) => (
          <Box component="li" key={slice.id} sx={{ display: "flex", alignItems: "center", gap: 1, py: 0.25 }}>
            <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: slice.color, flexShrink: 0 }} />
            <Typography variant="body2" sx={{ flex: 1 }}>{slice.label}</Typography>
            <Typography variant="body2" sx={{ color: "text.secondary" }}>
              {total > 0 ? `${((slice.value / total) * 100).toFixed(1)}%` : "—"}
            </Typography>
          </Box>
        ))}
      </Box>
    </Stack>
  );
}
