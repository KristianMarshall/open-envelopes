import { useState } from "react";
import { Box, Typography } from "@mui/material";
import { DateTime } from "luxon";
import RowEditDialog from "../../Components/RowEditDialog";
import AmountField from "../../Components/AmountField";
import { CHECKED_MEMO } from "../../Undo/resources/loan";
import { parseAmount } from "../../utils/amount";
import { formatMoney, shortDate } from "../../utils/common";
import { readStatementDate } from "../../Components/LoanDialog/loanForm";
import StatementDateField from "../../Components/LoanDialog/StatementDateField";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { checkResult } from "./loanWords";

/**
 * Compares a loan's worked out balance with the lender's. The lender's number
 * is saved as an ordinary Net Worth entry, through `addEntry(row)`, and the app
 * carries on from it. It can be from a statement: `statusOn(date)` is what the
 * app has for that day. Not one from before the latest entry, which stays what
 * the app works from. `status` is today's, null for a loan without an entry.
 */
export default function LoanCheckDialog({
  loan,
  status,
  statusOn,
  addEntry,
  onClose,
}) {
  usePrivacyMode();
  const [said, setSaid] = useState("");
  const [day, setDay] = useState(() => DateTime.now());
  const [showErrors, setShowErrors] = useState(false);
  const amount = parseAmount(said);
  const isValid = amount >= 0;
  const { date, error: dateError } = readStatementDate(day, status?.checkedDate);
  const then = date && statusOn(date);
  const result =
    isValid && then && checkResult(amount, then.owed, loan.loanPayment);

  const save = () => {
    if (!isValid || dateError) {
      setShowErrors(true);
      return false;
    }
    return addEntry({
      netWorthDate: date,
      netWorthAmt: amount,
      netWorthCatID: loan.netWorthCatID,
      netWorthMemo: CHECKED_MEMO,
      newRow: true,
    });
  };

  return (
    <RowEditDialog
      title={`Check ${loan.netWorthCatName}`}
      saveLabel="Use this number"
      onSave={save}
      onClose={onClose}
    >
      {then && (
        <Typography>
          {date === DateTime.now().toISODate()
            ? "The app says you owe "
            : `On ${shortDate(date)}, the app says you owed `}
          <strong>{formatMoney(then.owed)}</strong>.
        </Typography>
      )}
      <AmountField
        unsigned
        autoFocus
        label="What does your lender say?"
        value={said}
        onChange={setSaid}
        error={showErrors && !isValid}
        helperText={showErrors && !isValid ? "Enter what is owed" : undefined}
      />
      <StatementDateField
        value={day}
        onChange={setDay}
        earliest={status?.checkedDate}
        error={showErrors && Boolean(dateError)}
        helperText={
          (showErrors && dateError) || "Or your statement's date"
        }
      />
      {result && (
        <Box
          role="status"
          sx={{ p: 1.75, borderRadius: 2, bgcolor: "action.hover" }}
        >
          <Typography sx={{ fontWeight: "bold" }}>{result.title}</Typography>
          <Typography variant="body2">{result.hint}</Typography>
        </Box>
      )}
    </RowEditDialog>
  );
}
