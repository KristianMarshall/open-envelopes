import { useLoaderData, useSubmit } from "react-router-dom";
import { Button, ButtonGroup } from "@mui/material";
import {
  CalendarToday,
  KeyboardArrowLeft,
  KeyboardArrowRight,
} from "@mui/icons-material";
import { useState } from "react";

function MonthSelector() {
  const submit = useSubmit();
  const { monthDelta } = useLoaderData();
  const [monthSelector, setMonthSelector] = useState(parseInt(monthDelta) || 0);

  const handleMonthChange = (delta) => {
    setMonthSelector(monthSelector + delta);
    submit({ monthDelta: monthSelector + delta });
  };

  return (
    <ButtonGroup variant="outlined" aria-label="month select">
      <Button
        startIcon={<KeyboardArrowLeft />}
        onClick={() => handleMonthChange(1)}
      />
      <Button>
        <CalendarToday fontSize="small" />
      </Button>
      <Button
        disabled={!monthSelector}
        endIcon={<KeyboardArrowRight />}
        onClick={() => handleMonthChange(-1)}
      />
    </ButtonGroup>
  );
}

export default MonthSelector;
