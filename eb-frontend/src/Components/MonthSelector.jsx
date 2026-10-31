import { useLoaderData, useSubmit } from "react-router";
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

function MonthSelector() {
  const submit = useSubmit();
  const searchParams = new URL(window.location.href).searchParams;
  const { endDate } = useLoaderData();
  const [anchorEl, setAnchorEl] = useState(null);
  const currentDate = endDate ? DateTime.fromISO(endDate) : DateTime.now();

  const handleOneMonthChange = (delta) => {
    searchParams.set(
      "endDate",
      currentDate.plus({ months: delta }).toFormat("yyyy-MM"),
    );
    submit(searchParams);
  };

  const handleDateChange = (newDate) => {
    searchParams.set("endDate", newDate.toFormat("yyyy-MM"));
    submit(searchParams);
  };

  return (
    <>
      <Box sx={{ display: "inline-flex", m: 0.5 }}>
        <Stack spacing={0.25} sx={{ alignItems: "center" }}>
          <Typography variant="subtitle2">
            {currentDate.toLocaleString({ month: "long", year: "numeric" })}
          </Typography>
          <ButtonGroup variant="outlined" aria-label="month select">
            <Button
              aria-label="Previous month"
              startIcon={<KeyboardArrowLeft />}
              onClick={() => handleOneMonthChange(-1)}
            />
            <Button
              aria-label="Choose month"
              onClick={(e) => setAnchorEl(e.currentTarget)}
            >
              <CalendarToday fontSize="small" />
            </Button>
            <Button
              aria-label="Next month"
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
