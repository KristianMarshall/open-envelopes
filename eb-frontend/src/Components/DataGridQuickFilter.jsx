import { TextField } from "@mui/material";
import {
  QuickFilter,
  QuickFilterClear,
  QuickFilterControl,
} from "@mui/x-data-grid";

export default function DataGridQuickFilter({ label, clearLabel, sx }) {
  return (
    <QuickFilter defaultExpanded sx={sx}>
      <QuickFilterControl
        render={(props) => <TextField {...props} size="small" />}
        slotProps={{ htmlInput: { "aria-label": label } }}
      />
      <QuickFilterClear aria-label={clearLabel} />
    </QuickFilter>
  );
}
