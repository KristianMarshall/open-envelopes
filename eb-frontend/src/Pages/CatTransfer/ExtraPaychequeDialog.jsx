import { useState } from "react";
import {
  Alert,
  Box,
  InputAdornment,
  TextField,
  Typography,
} from "@mui/material";
import ListLine from "../../Components/ListLine";
import RowEditDialog from "../../Components/RowEditDialog";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import {
  formatMoney,
  formatMoneyNoCents,
  getCurrencyColour,
  leftText,
} from "../../utils/common";
import {
  monthlyShortfall,
  paydayWords,
  usualPaydays,
} from "../../utils/paydays";

const longMonth = (day) => day.toLocaleString({ month: "long" });

/**
 * A month's third (or fifth) paycheque, when the envelopes are full already:
 * what the coming months need of it, what is free, and a job for that.
 *
 * @param {object} pay - See utils/paydays.js
 * @param {DateTime} payday - The extra payday
 * @param {number} received
 * @param {number} needs - What the envelopes take a month
 * @param {{ amount: number, until: DateTime }} keep - See keepFromExtra
 * @param {number} available - Available to Budget's balance
 * @param {object[]} envelopes - `{ categoryID, categoryName, Balance }`
 * @param {(amounts: object[]) => Promise} onMove - Gets `{ categoryID, amount }`
 */
export default function ExtraPaychequeDialog({
  pay,
  payday,
  received,
  needs,
  keep,
  available,
  envelopes,
  onMove,
  onClose,
}) {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  const [texts, setTexts] = useState({});
  const [failure, setFailure] = useState(null);

  const amounts = Object.entries(texts)
    .map(([categoryID, text]) => ({
      categoryID: Number(categoryID),
      amount: Number(text),
    }))
    .filter(({ amount }) => amount !== 0);
  const moved = amounts.reduce((sum, one) => sum + one.amount, 0);
  const free = Math.max(available - keep.amount, 0);
  const left = Math.round((free - moved) * 100) / 100;

  const { usual, extra } = paydayWords(pay.timeOpLength);
  const keepMonths =
    payday.plus({ months: 1 }).month === keep.until.month
      ? longMonth(keep.until)
      : `${longMonth(payday.plus({ months: 1 }))} to ${longMonth(keep.until)}`;
  const listSx = { listStyle: "none", m: 0, p: 0 };

  const move = () => {
    setFailure(null);
    if (amounts.length > 0 && amounts.every(({ amount }) => amount > 0))
      return onMove(amounts);
    setFailure("Enter an amount above zero for at least one envelope.");
    return false;
  };

  return (
    <RowEditDialog
      title={`A ${extra} paycheque in ${longMonth(payday)}`}
      saveLabel={moved > 0 ? `Move ${formatMoney(moved)}` : "Move"}
      cancelLabel="Leave it there"
      error={failure}
      onSave={move}
      onClose={onClose}
    >
      <Box sx={{ textAlign: "center" }}>
        <Typography variant="h5" component="p">
          {formatMoney(received)}
        </Typography>
        <Typography sx={{ color: "text.secondary" }}>
          {longMonth(payday)}&rsquo;s envelopes are already full, so this one is{" "}
          {pay.payBonus ? "a bonus" : "extra"}.
        </Typography>
      </Box>
      <Box component="ul" aria-label="What is free" sx={listSx}>
        <ListLine
          name="Available to Budget"
          value={formatMoney(available)}
          color={getCurrencyColour(available)}
        />
        {keep.amount > 0 && (
          <ListLine
            name={`Keep for ${keepMonths}`}
            value={formatMoney(keep.amount)}
          />
        )}
        <ListLine name="Free to use" value={formatMoney(free)} bold />
      </Box>
      {keep.amount > 0 && (
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          {`${usual[0].toUpperCase()}${usual.slice(1)} paycheques bring ${formatMoneyNoCents(usualPaydays(pay.timeOpLength) * pay.categoryBudget)} a month and your envelopes take ${formatMoneyNoCents(needs)}, ${formatMoneyNoCents(monthlyShortfall(pay, needs))} more. The next extra one is ${keep.until.toLocaleString({ month: "long", day: "numeric" })}.`}
        </Typography>
      )}
      <Box sx={{ borderTop: 1, borderColor: "divider", pt: 2 }}>
        <Typography component="h3" sx={{ fontWeight: "bold" }}>
          Give it a job?
        </Typography>
        {/* Above the envelopes, so it is in view while they are filled in */}
        {left < 0 ? (
          <Alert severity="warning" sx={{ mt: 1 }}>
            {moved > available
              ? `This is ${formatMoney(moved - available)} more than you have.`
              : `This uses ${formatMoney(-left)} of what ${keepMonths} ${keep.until.hasSame(payday.plus({ months: 1 }), "month") ? "needs" : "need"}.`}
          </Alert>
        ) : (
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            {moved > 0
              ? `${formatMoney(left)} of it left. What you leave stays in Available to Budget.`
              : "It all stays in Available to Budget until you decide."}
          </Typography>
        )}
        <Box component="ul" aria-label="Envelopes" sx={listSx}>
          {envelopes.map((envelope) => (
            <EnvelopeAmount
              key={envelope.categoryID}
              envelope={envelope}
              value={texts[envelope.categoryID] ?? ""}
              onChange={(text) =>
                setTexts((now) => ({ ...now, [envelope.categoryID]: text }))
              }
            />
          ))}
        </Box>
      </Box>
    </RowEditDialog>
  );
}

function EnvelopeAmount({ envelope, value, onChange }) {
  return (
    <Box
      component="li"
      sx={{ display: "flex", alignItems: "center", gap: 2, pt: 1.5 }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography noWrap>{envelope.categoryName}</Typography>
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          {leftText(envelope.Balance ?? 0)}
        </Typography>
      </Box>
      <TextField
        size="small"
        type="number"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        sx={{ width: "9rem", flexShrink: 0 }}
        slotProps={{
          input: {
            startAdornment: <InputAdornment position="start">$</InputAdornment>,
          },
          htmlInput: {
            inputMode: "decimal",
            "aria-label": `Amount for ${envelope.categoryName}`,
          },
        }}
      />
    </Box>
  );
}
