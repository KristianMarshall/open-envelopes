import { DateTime } from "luxon";
import { DatePicker } from "#mui-x/datePickers";

/**
 * The day a loan's balance is from, beside its amount: today, or a statement's
 * date. `earliest` (yyyy-MM-dd, optional) is the first day offered. Its checks
 * are readStatementDate's (loanForm.js).
 */
export default function StatementDateField({
  value,
  onChange,
  earliest,
  error,
  helperText,
}) {
  return (
    <DatePicker
      label="On"
      value={value}
      onChange={onChange}
      disableFuture
      minDate={earliest ? DateTime.fromISO(earliest) : undefined}
      slotProps={{ textField: { fullWidth: true, error, helperText } }}
    />
  );
}
