import { useLoaderData, useSubmit } from "react-router-dom";
import { Button, ButtonGroup, Popover, Typography } from "@mui/material";
import {
  CalendarToday,
  KeyboardArrowLeft,
  KeyboardArrowRight,
} from "@mui/icons-material";
import { useEffect, useState } from "react";
import { DateCalendar } from "@mui/x-date-pickers";
import { DateTime, Duration } from "luxon";
import { Box, Stack } from "@mui/system";

function MonthSelector() {
  const submit = useSubmit();
  const { monthDelta } = useLoaderData();
  const [anchorEl, setAnchorEl] = useState(null);
  const [selectedDate, setSelectedDate] = useState(DateTime.local());

  const handleOneMonthChange = (delta) => {
    submit({ monthDelta: (parseInt(monthDelta) || 0) + delta });
  };

  const handleDateChange = (newDate) => {
    setSelectedDate(newDate);
    submit({
      monthDelta: Math.floor(DateTime.local().diff(newDate, "months").months),
    });
  };

  useEffect(() => {
    setSelectedDate(
      DateTime.local().minus(
        Duration.fromObject({ months: parseInt(monthDelta) || 0 })
      )
    );
  }, [monthDelta]);

  return (
    <>
      <Box display="inline-flex" m={0.5}>
        <Stack alignItems="center" spacing={0.25}>
          <Typography variant="subtitle2">
            {selectedDate.toLocaleString({ month: "long", year: "numeric" })}
          </Typography>
          <ButtonGroup variant="outlined" aria-label="month select">
            <Button
              startIcon={<KeyboardArrowLeft />}
              onClick={() => handleOneMonthChange(1)}
            />
            <Button onClick={(e) => setAnchorEl(e.currentTarget)}>
              <CalendarToday fontSize="small" />
            </Button>
            <Button
              endIcon={<KeyboardArrowRight />}
              onClick={() => handleOneMonthChange(-1)}
            />
          </ButtonGroup>
        </Stack>
        <Popover
          id={Boolean(anchorEl) ? "simple-popover" : undefined}
          disableScrollLock={true}
          open={Boolean(anchorEl)}
          anchorEl={anchorEl}
          onClose={() => setAnchorEl(null)}
          anchorOrigin={{
            vertical: "bottom",
            horizontal: "left",
          }}
        >
          <DateCalendar
            views={["year", "month"]}
            openTo="month"
            value={selectedDate}
            onChange={handleDateChange}
            onMonthChange={() => setAnchorEl(null)}
          />
        </Popover>
      </Box>
    </>
  );
}

export default MonthSelector;
