import { ToggleButton, ToggleButtonGroup } from "@mui/material";

/**
 * Legend and Stack toggles for the charts on Net Worth and Account Reports.
 * Each toggle reports its new state through its own callback.
 */
export default function ChartOptions({
  legend,
  stack,
  onLegendChange,
  onStackChange,
}) {
  return (
    <ToggleButtonGroup
      size="small"
      color="primary"
      aria-label="Chart options"
      value={[...(legend ? ["legend"] : []), ...(stack ? ["stack"] : [])]}
      onChange={(_event, chosen) => {
        if (chosen.includes("legend") !== legend) onLegendChange(!legend);
        if (chosen.includes("stack") !== stack) onStackChange(!stack);
      }}
    >
      <ToggleButton value="legend">Legend</ToggleButton>
      <ToggleButton value="stack">Stack</ToggleButton>
    </ToggleButtonGroup>
  );
}
