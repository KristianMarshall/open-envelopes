import { Box, InputAdornment, TextField } from "@mui/material";
import { Search } from "@mui/icons-material";
import {
  QuickFilter,
  QuickFilterClear,
  QuickFilterControl,
  QuickFilterTrigger,
  ToolbarButton,
} from "@mui/x-data-grid";

export default function DataGridQuickFilter({ label, clearLabel, sx }) {
  return (
    <QuickFilter
      sx={sx}
      render={(props, state) => (
        <Box
          {...props}
          data-expanded={state.expanded}
          sx={[
            {
              display: "grid",
              alignItems: "center",
              "& .quickFilter-trigger, & .quickFilter-control": {
                gridArea: "1 / 1",
              },
              "& .quickFilter-trigger": {
                width: "min-content",
                height: "min-content",
                zIndex: 1,
                transition: (theme) => theme.transitions.create("opacity"),
              },
              "& .quickFilter-control": {
                overflowX: "clip",
                width: 260,
                opacity: 1,
                transition: (theme) =>
                  theme.transitions.create(["width", "opacity"]),
              },
              '&[data-expanded="false"] .quickFilter-trigger': {
                opacity: 1,
                pointerEvents: "auto",
              },
              '&[data-expanded="false"] .quickFilter-control': {
                width: "var(--trigger-width)",
                opacity: 0,
              },
              '&[data-expanded="true"] .quickFilter-trigger': {
                opacity: 0,
                pointerEvents: "none",
              },
            },
            props.sx,
          ]}
        />
      )}
    >
      <QuickFilterTrigger
        aria-label="Search"
        render={(props) => (
          <ToolbarButton {...props} className="quickFilter-trigger">
            <Search fontSize="small" />
          </ToolbarButton>
        )}
      />
      <QuickFilterControl
        className="quickFilter-control"
        render={(props) => {
          const { ref, slotProps, value, ...textFieldProps } = props;

          return (
            <TextField
              {...textFieldProps}
              inputRef={ref}
              size="small"
              slotProps={{
                ...slotProps,
                input: {
                  ...slotProps?.input,
                  startAdornment: (
                    <InputAdornment position="start">
                      <Search fontSize="small" />
                    </InputAdornment>
                  ),
                  endAdornment: value ? (
                    <InputAdornment position="end">
                      <QuickFilterClear aria-label={clearLabel} />
                    </InputAdornment>
                  ) : null,
                },
              }}
            />
          );
        }}
        slotProps={{ htmlInput: { "aria-label": label } }}
      />
    </QuickFilter>
  );
}
