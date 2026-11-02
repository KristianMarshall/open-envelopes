import { ToggleButton, ToggleButtonGroup } from "@mui/material";

/**
 * Compact Legend and Stack toggles for a chart on a small screen, where the
 * switches used on wider screens take too much room. Each toggle reports its
 * new state through its own callback.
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
