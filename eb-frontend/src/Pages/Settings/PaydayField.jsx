import { useState } from "react";
import { FormControl, InputLabel, MenuItem, Select } from "@mui/material";
import { DateTime } from "luxon";
import { DatePicker } from "#mui-x/datePickers";
import { isFirstAndFifteenth, nextPaydays } from "../../utils/paydays";

const FIRST_AND_15TH = "first";
const LAST_AND_15TH = "last";

/**
 * When the pay comes: the next payday, or which two days of the month for
 * semi-monthly pay. `onSave(payDate)` gets the payday the others are counted
 * from (`yyyy-MM-dd`, see utils/paydays.js).
 */
export default function PaydayField({ pay, onSave }) {
  if (pay.timeOpLength === 24) return <TwoDaysField pay={pay} onSave={onSave} />;
  // The next payday moves on by itself, and then the field starts over; also
  // after a save, since a later payday of the same rhythm isn't the next one
  const next = nextPaydays(pay, 1)[0]?.toISODate() ?? null;
  return (
    <NextPaydayField
      key={`${pay.payDate} ${next}`}
      next={next}
      onSave={onSave}
    />
  );
}

function NextPaydayField({ next, onSave }) {
  const saved = next && DateTime.fromISO(next);
  const [day, setDay] = useState(saved);
  const save = (value) => {
    if (!value?.isValid || value.year < 2000) setDay(saved);
    else if (value.toISODate() !== next) onSave(value.toISODate());
  };
  return (
    <DatePicker
      label="Next payday"
      value={day}
      // While it is typed every change is a date already (a year of 0002), so
      // a typed one is saved on leaving the field and a picked one at once
      onChange={setDay}
      onAccept={(value, { source }) => source === "view" && save(value)}
      slotProps={{
        textField: {
          variant: "filled",
          fullWidth: true,
          onBlur: () => save(day),
        },
      }}
    />
  );
}

function TwoDaysField({ pay, onSave }) {
  const today = DateTime.now();
  const saved =
    pay.payDate &&
    (isFirstAndFifteenth(pay.payDate) ? FIRST_AND_15TH : LAST_AND_15TH);
  return (
    <FormControl variant="filled" fullWidth>
      <InputLabel id="paid-on-label">Paid on</InputLabel>
      <Select
        labelId="paid-on-label"
        value={saved || ""}
        // One that isn't past: paydays before it count as not tracked
        onChange={(event) =>
          onSave(
            (event.target.value === FIRST_AND_15TH
              ? today.plus({ months: 1 }).startOf("month")
              : today.endOf("month")
            ).toISODate(),
          )
        }
      >
        <MenuItem value={FIRST_AND_15TH}>1st and 15th</MenuItem>
        <MenuItem value={LAST_AND_15TH}>15th and last day</MenuItem>
      </Select>
    </FormControl>
  );
}
