import { useState } from "react";
import {
  Box,
  InputAdornment,
  MenuItem,
  TextField,
  Typography,
} from "@mui/material";
import { DateTime } from "luxon";
import { DatePicker } from "#mui-x/datePickers";
import RowEditDialog from "../RowEditDialog";
import AmountField from "../AmountField";
import { changeLoan, setUpLoan, stopLoan } from "../../Undo/resources/loan";
import { parseAmount } from "../../utils/amount";
import { paymentDates } from "../../utils/loan";
import {
  FREQUENCIES,
  hasErrors,
  LOAN_KINDS,
  readStatementDate,
  readTerms,
} from "./loanForm";
import PayoffNote from "./PayoffNote";
import StatementDateField from "./StatementDateField";

const NEW_ITEM = "new";

/** The next payment of a saved loan, whichever one it was set up with */
const nextPayment = (loan) =>
  DateTime.fromISO(
    paymentDates(loan, DateTime.now().toISODate()).next().value,
  );

/**
 * Sets up a loan (docs/code/loans.md), or changes one's terms: a full screen on
 * a phone, a small window on a wider one. It saves by itself and records the
 * undo step; `onSaved` then lets the page reload.
 *
 * - `loan` is the row to change. Without it one is set up: on `item`, or else on
 *   one of `items` (the Net Worth liabilities that aren't loans yet) or a new
 *   one, called `name` to start with.
 * - `owed` (optional, for a saved loan) shows when it will be paid off.
 */
export default function LoanDialog({
  loan,
  items = [],
  item,
  name: startName = "",
  owed: knownOwed,
  onSaved,
  onClose,
}) {
  const isNew = !loan;
  const sameName = items.find(
    (one) =>
      one.netWorthCatName.trim().toLowerCase() ===
      startName.trim().toLowerCase(),
  );
  const [itemID, setItemID] = useState(
    (item ?? sameName)?.netWorthCatID ?? (items.length ? "" : NEW_ITEM),
  );
  const [name, setName] = useState(startName);
  const [owed, setOwed] = useState("");
  const [owedOn, setOwedOn] = useState(() => DateTime.now());
  const [kind, setKind] = useState(loan?.loanKind ?? "");
  const [rate, setRate] = useState(loan ? String(loan.loanRate) : "");
  const [payment, setPayment] = useState(loan ? String(loan.loanPayment) : "");
  const [frequency, setFrequency] = useState(loan?.loanFrequency ?? 12);
  const [payday, setPayday] = useState(() => (loan ? nextPayment(loan) : null));
  const [showErrors, setShowErrors] = useState(false);

  const { terms, errors } = readTerms({
    kind,
    rate,
    payment,
    frequency,
    payday,
  });
  const termsAreComplete = !hasErrors(errors);
  // The date shown is the next one of the saved payday's own (the 31st may
  // show as February 28), so one that wasn't changed keeps it
  if (loan && terms.loanPayday === nextPayment(loan).toISODate())
    terms.loanPayday = loan.loanPayday;
  // A new loan's balance is from the day picked, a saved one's is today's
  const owedDate = readStatementDate(owedOn);
  const owedAmount = isNew ? parseAmount(owed) : knownOwed;
  if (isNew) {
    errors.item = itemID === "" ? "Pick one" : undefined;
    errors.name =
      itemID === NEW_ITEM && name.trim() === "" ? "Enter a name" : undefined;
    errors.owed = owedAmount > 0 ? undefined : "Enter what is owed";
    errors.owedOn = owedDate.error;
  }
  const shown = (field, hint) => ({
    error: showErrors && Boolean(errors[field]),
    helperText: (showErrors && errors[field]) || hint,
  });

  const save = async () => {
    if (hasErrors(errors)) {
      setShowErrors(true);
      return false;
    }
    if (isNew)
      await setUpLoan({
        item: item ?? items.find((one) => one.netWorthCatID === itemID),
        name: name.trim(),
        owed: owedAmount,
        date: owedDate.date,
        terms,
      });
    else await changeLoan(loan, terms);
    onSaved();
  };
  const stop = async () => {
    await stopLoan(loan);
    onSaved();
  };

  return (
    <RowEditDialog
      title={
        loan
          ? `Edit ${loan.netWorthCatName}`
          : `Set up ${item?.netWorthCatName ?? "a loan"}`
      }
      onClose={onClose}
      onSave={save}
      onDelete={isNew ? undefined : stop}
      deleteLabel="Stop working out its balance"
    >
      {isNew && !item && items.length > 0 && (
        <TextField
          select
          fullWidth
          label="On Net Worth already?"
          value={itemID}
          onChange={(event) => setItemID(event.target.value)}
          {...shown("item", "Its old entries stay, and it is counted once.")}
        >
          {items.map((one) => (
            <MenuItem key={one.netWorthCatID} value={one.netWorthCatID}>
              Yes, it is &ldquo;{one.netWorthCatName}&rdquo;
            </MenuItem>
          ))}
          <MenuItem value={NEW_ITEM}>No, add it</MenuItem>
        </TextField>
      )}
      {isNew && itemID === NEW_ITEM && (
        <TextField
          fullWidth
          label="Name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoComplete="off"
          slotProps={{ htmlInput: { maxLength: 255 } }}
          {...shown("name", items.length ? undefined : "It goes on Net Worth.")}
        />
      )}
      <TextField
        select
        fullWidth
        label="Kind of loan"
        value={kind}
        onChange={(event) => setKind(event.target.value)}
        {...shown("kind", "It decides how often interest is added.")}
      >
        {LOAN_KINDS.map((one) => (
          <MenuItem key={one.value} value={one.value}>
            {one.label}
          </MenuItem>
        ))}
      </TextField>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          gap: 2,
        }}
      >
        {isNew && (
          <>
            <AmountField
              unsigned
              label="Owed"
              value={owed}
              onChange={setOwed}
              {...shown("owed")}
            />
            <StatementDateField
              value={owedOn}
              onChange={setOwedOn}
              {...shown("owedOn", "Or your statement's date")}
            />
          </>
        )}
        <TextField
          label="Interest rate"
          value={rate}
          onChange={(event) => setRate(event.target.value)}
          autoComplete="off"
          slotProps={{
            input: {
              endAdornment: <InputAdornment position="end">%</InputAdornment>,
            },
            htmlInput: { inputMode: "decimal" },
          }}
          {...shown("rate")}
        />
        <AmountField
          unsigned
          label="Payment"
          value={payment}
          onChange={setPayment}
          {...shown("payment")}
        />
        <TextField
          select
          label="How often"
          value={frequency}
          onChange={(event) => setFrequency(event.target.value)}
        >
          {FREQUENCIES.map((one) => (
            <MenuItem key={one.value} value={one.value}>
              {one.label}
            </MenuItem>
          ))}
        </TextField>
        <DatePicker
          label="Next payment"
          value={payday}
          onChange={setPayday}
          slotProps={{
            textField: {
              fullWidth: true,
              ...shown(
                "payday",
                frequency === 24
                  ? "The other one of the month is 15 days apart."
                  : undefined,
              ),
            },
          }}
        />
      </Box>
      {kind.endsWith("Mortgage") && (
        <Typography variant="body2" sx={{ color: "text.secondary", mt: -1 }}>
          If your payment includes property tax or insurance, leave that part
          out.
        </Typography>
      )}
      {!isNew && (
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          A change here also changes the past months the app worked out. The
          balances you entered stay.
        </Typography>
      )}
      {owedAmount > 0 && owedDate.date && termsAreComplete && (
        <PayoffNote terms={terms} owed={owedAmount} date={owedDate.date} />
      )}
    </RowEditDialog>
  );
}
