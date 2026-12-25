// The row above a Portfolio chart: what changed over its time range (the
// children) beside the period it shows, with arrows to the same range earlier
// and later and a calendar for the day it ends on, as the month selector of
// the Dashboard and the reports has.
import { useState } from "react";
import { Box, Button, ButtonGroup, Popover, Stack } from "@mui/material";
import {
  CalendarToday,
  KeyboardArrowLeft,
  KeyboardArrowRight,
} from "@mui/icons-material";
import { DateTime } from "luxon";
import { DateCalendar } from "#mui-x/datePickers";
import { shortDate } from "../../utils/common";
import { rangeStart, stepEnd } from "./chartOptions";

/**
 * @param {string} range - The time range; All is everything, so it has no
 *   other period to go to
 * @param {string} end - The day the chart's period ends on (yyyy-MM-dd)
 * @param {string} today - The page's date, the last one to go to
 * @param {(end: string|null) => void} onEndChange - null for today
 * @param {string} [minDate] - The first day there is anything to show
 * @param {{ shown: string, previous: string, next: string|null }} [day] - For
 *   1D: the trading day shown and the ones around it, once known
 */
export default function PeriodRow({
  range,
  end,
  today,
  onEndChange,
  minDate,
  day,
  children,
}) {
  const [anchorEl, setAnchorEl] = useState(null);
  const goTo = (date) => onEndChange(date >= today ? null : date);
  const start = rangeStart(range, end);
  const label =
    range === "1D"
      ? shortDate(day?.shown ?? end)
      : `${shortDate(start)} – ${shortDate(end)}`;
  const isLast = end >= today;
  const isFirst = Boolean(minDate) && range !== "1D" && start <= minDate;
  return (
    <Stack
      direction="row"
      sx={{ alignItems: "center", flexWrap: "wrap", columnGap: 2, rowGap: 0.5, my: 0.5 }}
    >
      {/* Beside the period, or above it on a phone */}
      <Box sx={{ flex: "1 1 240px", minWidth: 0, minHeight: 20 }}>
        {children}
      </Box>
      {range !== "All" && (
        <ButtonGroup size="small" variant="outlined" aria-label="Period">
          <Button
            aria-label="Earlier"
            disabled={isFirst}
            onClick={() => goTo(day?.previous ?? stepEnd(range, end, -1))}
          >
            <KeyboardArrowLeft fontSize="small" />
          </Button>
          <Button
            startIcon={<CalendarToday fontSize="small" />}
            aria-label={`${label}, choose the last day`}
            onClick={(event) => setAnchorEl(event.currentTarget)}
            sx={{ textTransform: "none", whiteSpace: "nowrap" }}
          >
            {label}
          </Button>
          <Button
            aria-label="Later"
            disabled={isLast}
            onClick={() => goTo(day?.next ?? stepEnd(range, end, 1))}
          >
            <KeyboardArrowRight fontSize="small" />
          </Button>
        </ButtonGroup>
      )}
      <Popover
        disableScrollLock
        open={Boolean(anchorEl)}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
      >
        <Stack>
          <Button
            onClick={() => {
              onEndChange(null);
              setAnchorEl(null);
            }}
          >
            Today
          </Button>
          <DateCalendar
            value={DateTime.fromISO(end)}
            minDate={minDate ? DateTime.fromISO(minDate) : undefined}
            maxDate={DateTime.fromISO(today)}
            onChange={(date, state) => {
              // Choosing a year or month goes on to the day
              if (state !== "finish") return;
              goTo(date.toISODate());
              setAnchorEl(null);
            }}
          />
        </Stack>
      </Popover>
    </Stack>
  );
}
