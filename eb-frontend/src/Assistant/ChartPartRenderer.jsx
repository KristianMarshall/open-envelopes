// Draws the show_chart tool's chart inside the assistant's chat. MUI X Chat's
// `tool` renderer would replace every tool card (approval buttons included),
// so toMuiMessages turns a show_chart call into a `data-chart` message part
// instead and AssistantPanel passes this as that part's renderer.
import { Box, Typography } from "@mui/material";
import { BarChart, LineChart, PieChart } from "#mui-x/charts";
import { chartProps } from "./chartProps";

const CHARTS = { bar: BarChart, line: LineChart, pie: PieChart };
const CHART_HEIGHT = 240;

export default function ChartPartRenderer({ part }) {
  const { kind, title, props } = chartProps(part.data);
  const Chart = CHARTS[kind];
  return (
    // minWidth 0 lets the chart shrink to the panel instead of widening it
    <Box
      role="figure"
      aria-label={title ?? "Chart"}
      sx={{ minWidth: 0, width: "100%" }}
    >
      {title && (
        <Typography variant="subtitle2" sx={{ px: 1 }}>
          {title}
        </Typography>
      )}
      <Chart {...props} height={CHART_HEIGHT} />
    </Box>
  );
}
