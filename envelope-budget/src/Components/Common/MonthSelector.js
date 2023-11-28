import { useLoaderData, useSubmit } from "react-router-dom";
import { Button, ButtonGroup } from "@mui/material";
import {
  CalendarToday,
  KeyboardArrowLeft,
  KeyboardArrowRight,
} from "@mui/icons-material";
import { useState } from "react";
import { DatePicker } from "@mui/x-date-pickers";

function MonthSelector() {
  const submit = useSubmit();
  const { monthDelta } = useLoaderData();
  const [monthSelector, setMonthSelector] = useState(parseInt(monthDelta) || 0);
  const [showDate, setShowDate] = useState(false);

  const handleMonthChange = (delta) => {
    setMonthSelector(monthSelector + delta);
    submit({ monthDelta: monthSelector + delta });
  };

  return (
    <>
      <DatePicker open={showDate} />
      <ButtonGroup variant="outlined" aria-label="month select">
        <Button
          startIcon={<KeyboardArrowLeft />}
          onClick={() => handleMonthChange(1)}
        />
        <Button onClick={() => setShowDate(!showDate)}>
          <CalendarToday fontSize="small" />
        </Button>
        <Button
          disabled={!monthSelector}
          endIcon={<KeyboardArrowRight />}
          onClick={() => handleMonthChange(-1)}
        />
      </ButtonGroup>
    </>
  );
}

export default MonthSelector;
