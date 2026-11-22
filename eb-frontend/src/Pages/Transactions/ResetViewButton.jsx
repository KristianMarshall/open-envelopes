// The Transactions toolbar's "Reset view" button: clears everything the grid
// (or the assistant) piled on, in one go: filters and search, row grouping,
// aggregation, pivoting, the sort back to the page's default, and the chart.
import { RestartAlt } from "@mui/icons-material";
import { ToolbarButton, useGridApiContext } from "#mui-x/dataGrid";

export default function ResetViewButton({ defaultSortModel, onCloseChart }) {
  const apiRef = useGridApiContext();
  const reset = () => {
    const api = apiRef.current;
    onCloseChart();
    api.setPivotActive(false);
    api.setPivotModel({ rows: [], columns: [], values: [] });
    api.setFilterModel({ items: [], quickFilterValues: [] });
    api.setRowGroupingModel([]);
    api.setAggregationModel({});
    api.setSortModel(defaultSortModel);
  };
  return (
    <ToolbarButton aria-label="Reset view" title="Reset view" onClick={reset}>
      <RestartAlt fontSize="small" />
    </ToolbarButton>
  );
}
