import { useState } from "react";
import { Box, Typography } from "@mui/material";
import { DateTime } from "luxon";
import RowEditDialog from "../../Components/RowEditDialog";
import AmountField from "../../Components/AmountField";
import { CHECKED_MEMO } from "../../Undo/resources/loan";
import { parseAmount } from "../../utils/amount";
import { formatMoney } from "../../utils/common";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { checkResult } from "./loanWords";

/**
 * Compares a loan's worked out balance with the lender's. The lender's number
 * is saved as an ordinary Net Worth entry for today, through `addEntry(row)`,
 * and the app carries on from it. `status` is null for a loan without an entry.
 */
export default function LoanCheckDialog({ loan, status, addEntry, onClose }) {
  usePrivacyMode();
  const [said, setSaid] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const amount = parseAmount(said);
  const isValid = amount >= 0;
  const result =
    isValid && status && checkResult(amount, status.owed, loan.loanPayment);

  const save = () => {
    if (!isValid) {
      setShowErrors(true);
      return false;
    }
    return addEntry({
      netWorthDate: DateTime.now().toISODate(),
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
      {status && (
        <Typography>
          The app says you owe <strong>{formatMoney(status.owed)}</strong>{" "}
          today.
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
