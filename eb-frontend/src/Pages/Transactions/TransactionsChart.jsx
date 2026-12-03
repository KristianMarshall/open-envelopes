// The chart strip above the Transactions grid: Data Grid Premium's charts
// integration. The toolbar's Chart button opens MUI's charts panel; once a
// chart type is chosen this strip shows the chart, which follows the grid's
// filters, grouping and aggregation, until its close button clears it. The
// assistant fills the same chart through set_grid_view. Transactions renders
// it, and the grid, inside GridChartsIntegrationContextProvider.
import { Close } from "@mui/icons-material";
import { Box, IconButton, Tooltip } from "@mui/material";
import { useEffect } from "react";
import { useLoaderData } from "react-router";
import {
  GridChartsRendererProxy,
  useGridChartsIntegrationContext,
} from "#mui-x/dataGrid";
import { ChartsRenderer } from "#mui-x/charts";
import {
  CHART_ID,
  dimensionLabel,
  formatChartProps,
} from "./transactionChart";
import { usePrivacyMode } from "../../Privacy/privacyMode";

// Names instead of IDs on the category axis, currency on the values
function TransactionChartRenderer({ dimensions, ...props }) {
  const maps = useLoaderData();
  // Re-renders when privacy mode flips: formatChartProps hides the amounts
  usePrivacyMode();
  const labelled = dimensions.map((dimension) => ({
    ...dimension,
    data: dimension.data.map((value) =>
      dimensionLabel(dimension.id, value, maps),
    ),
  }));
  return (
    <ChartsRenderer
      {...props}
      dimensions={labelled}
      onRender={(type, chartProps, Component) => (
        <Component {...formatChartProps(type, chartProps)} />
      )}
    />
  );
}

export default function TransactionsChart({
  open,
  onHasChartChange,
  onClose,
}) {
  // Whether a chart type is chosen, for the page's layout (see Transactions)
  const { chartStateLookup } = useGridChartsIntegrationContext();
  const hasChart = Boolean(chartStateLookup[CHART_ID]?.type);
  useEffect(() => onHasChartChange(hasChart), [hasChart, onHasChartChange]);

  return (
    // The proxy stays mounted while the strip is closed: it registers the
    // chart, which the panel and the assistant need before one is drawn
    <Box
      role="region"
      aria-label="Chart"
      sx={{
        display: open ? "block" : "none",
        position: "relative",
        flexShrink: 0,
        mb: 1,
      }}
    >
      <Tooltip title="Close chart">
        <IconButton
          aria-label="Close chart"
          size="small"
          onClick={onClose}
          sx={{ position: "absolute", top: 0, right: 0, zIndex: 1 }}
        >
          <Close fontSize="small" />
        </IconButton>
      </Tooltip>
      <GridChartsRendererProxy
        id={CHART_ID}
        label="Chart"
        renderer={TransactionChartRenderer}
      />
    </Box>
  );
}
