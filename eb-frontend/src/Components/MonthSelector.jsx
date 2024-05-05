import { Button, ButtonGroup, Popover, Typography } from "@mui/material";
import {
  CalendarToday,
  KeyboardArrowLeft,
  KeyboardArrowRight,
} from "@mui/icons-material";
import { useState } from "react";
import { DateCalendar } from "@mui/x-date-pickers";
import { DateTime } from "luxon";
import { Box, Stack } from "@mui/system";
import { updateSearchParamsNoNavigation } from "../utils/common";

function MonthSelector({ endDate, onChange }) {
  const [anchorEl, setAnchorEl] = useState(null);
  const currentDate = endDate ? DateTime.fromISO(endDate) : DateTime.now();

  const handleOneMonthChange = (delta) => {
    updateSearchParamsNoNavigation(
      "endDate",
      currentDate.plus({ months: delta }).toFormat("yyyy-MM")
    );
    onChange(currentDate.plus({ months: delta }));
  };

  const handleDateChange = (newDate) => {
    updateSearchParamsNoNavigation("endDate", newDate.toFormat("yyyy-MM"));
    onChange(newDate);
  };

  return (
    <>
      <Box display="inline-flex" m={0.5}>
        <Stack alignItems="center" spacing={0.25}>
          <Typography variant="subtitle2">
            {currentDate.toLocaleString({ month: "long", year: "numeric" })}
          </Typography>
          <ButtonGroup variant="outlined" aria-label="month select">
            <Button
              startIcon={<KeyboardArrowLeft />}
              onClick={() => handleOneMonthChange(-1)}
            />
            <Button onClick={(e) => setAnchorEl(e.currentTarget)}>
              <CalendarToday fontSize="small" />
            </Button>
            <Button
              endIcon={<KeyboardArrowRight />}
              onClick={() => handleOneMonthChange(1)}
            />
          </ButtonGroup>
        </Stack>
        <Popover
          id={anchorEl ? "simple-popover" : undefined}
          disableScrollLock={true}
          open={Boolean(anchorEl)}
          anchorEl={anchorEl}
          onClose={() => setAnchorEl(null)}
          anchorOrigin={{
            vertical: "bottom",
            horizontal: "left",
          }}
        >
          <Stack>
            <Button onClick={() => handleDateChange(DateTime.now())}>
              Today
            </Button>
            <DateCalendar
              views={["year", "month"]}
              openTo="month"
              value={currentDate}
              onChange={handleDateChange}
              // onMonthChange={() => setAnchorEl(null)}
            />
          </Stack>
        </Popover>
      </Box>
    </>
  );
}

export default MonthSelector;
