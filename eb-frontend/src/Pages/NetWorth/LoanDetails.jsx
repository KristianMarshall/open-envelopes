import { useId, useState } from "react";
import {
  Box,
  Button,
  Dialog,
  DialogContent,
  IconButton,
  LinearProgress,
  Slider,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { Close } from "@mui/icons-material";
import useBackCloses from "../../Hooks/useBackCloses";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { formatMoney, shortDate } from "../../utils/common";
import { loanPayoff } from "../../utils/loan";
import { payoffText } from "../../utils/loanText";
import { checkedText, extraStep, soonerText } from "./loanWords";

/**
 * One loan: what is owed `today`, where the last payment went, and what paying
 * more would do. `onCheck` and `onEdit` open their own dialogs over this one.
 * `status` is null for a loan without an entry yet.
 */
export default function LoanDetails({
  loan,
  status,
  today,
  onCheck,
  onEdit,
  onClose,
}) {
  const titleId = useId();
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  useBackCloses(onClose);
  const isPhone = useMediaQuery((theme) => theme.breakpoints.down("sm"));

  return (
    <Dialog
      open
      fullScreen={isPhone}
      fullWidth
      maxWidth="xs"
      onClose={onClose}
      aria-labelledby={titleId}
    >
      <Box sx={{ display: "flex", alignItems: "center", p: 1, gap: 1 }}>
        <IconButton aria-label="Close" onClick={onClose}>
          <Close />
        </IconButton>
        <Typography
          id={titleId}
          component="h2"
          noWrap
          sx={{ flex: 1, minWidth: 0, fontSize: "1.25rem", fontWeight: 500 }}
        >
          {loan.netWorthCatName}
        </Typography>
      </Box>
      <DialogContent
        sx={{ display: "flex", flexDirection: "column", gap: 2.5, pt: 1 }}
      >
        {status ? (
          <div>
            <Typography variant="body2" sx={{ color: "text.secondary" }}>
              You owe
            </Typography>
            <Typography sx={{ fontSize: "2rem", fontWeight: "bold" }}>
              {formatMoney(status.owed)}
            </Typography>
            <Typography variant="body2" sx={{ color: "text.secondary" }}>
              {checkedText(status, today)}
            </Typography>
          </div>
        ) : (
          <Typography>
            Enter what your lender says you owe, and the app works out the rest.
          </Typography>
        )}
        <Box sx={{ display: "flex", gap: 1 }}>
          <Button
            variant="contained"
            onClick={onCheck}
            sx={{ flex: 1, textTransform: "none" }}
          >
            Check the balance
          </Button>
          <Button
            variant="outlined"
            onClick={onEdit}
            sx={{ flex: 1, textTransform: "none" }}
          >
            Edit loan
          </Button>
        </Box>
        {status?.lastPayment && <LastPayment payment={status.lastPayment} />}
        {status?.owed > 0 && (
          <>
            <PayMore loan={loan} owed={status.owed} today={today} />
            <Typography variant="body2" sx={{ color: "text.secondary" }}>
              {payoffText(loanPayoff(loan, status.owed, today), status.owed)},
              at {loan.loanRate}%
            </Typography>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** How a payment was split between the loan and its interest */
function LastPayment({ payment: { date, interest, principal } }) {
  const paid = interest + principal;
  return (
    <div>
      <Typography sx={{ fontWeight: 500 }}>
        Your {formatMoney(paid)} on {shortDate(date)}
      </Typography>
      {/* A payment smaller than the interest takes nothing off */}
      {principal > 0 && (
        <LinearProgress
          aria-hidden
          variant="determinate"
          value={(principal / paid) * 100}
          sx={{
            height: 12,
            borderRadius: 6,
            my: 0.75,
            bgcolor: "warning.light",
          }}
        />
      )}
      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
        <Typography variant="body2">
          {principal >= 0
            ? `${formatMoney(principal)} off the loan`
            : `${formatMoney(-principal)} added to the loan`}
        </Typography>
        <Typography variant="body2">{formatMoney(interest)} interest</Typography>
      </Box>
    </div>
  );
}

/** What more on every payment would do; it changes nothing */
function PayMore({ loan, owed, today }) {
  const labelId = useId();
  const step = extraStep(loan.loanPayment);
  const [extra, setExtra] = useState(step * 2);
  const { title, hint } =
    extra === 0
      ? { title: "Move the slider", hint: "to see what paying more does" }
      : soonerText(
          loanPayoff(loan, owed, today),
          loanPayoff(loan, owed, today, extra),
        );
  return (
    <Box sx={{ p: 2, borderRadius: 2, bgcolor: "action.hover" }}>
      <Typography id={labelId} sx={{ fontWeight: 500 }}>
        {`What if you paid $${extra} more ${loan.loanFrequency === 12 ? "a month" : "each payment"}?`}
      </Typography>
      {/* Room for the thumb at both ends */}
      <Box sx={{ px: 1 }}>
        <Slider
          aria-labelledby={labelId}
          value={extra}
          onChange={(_event, value) => setExtra(value)}
          min={0}
          max={step * 10}
          step={step}
        />
      </Box>
      <div role="status">
        <Typography sx={{ fontSize: "1.25rem", fontWeight: "bold" }}>
          {title}
        </Typography>
        <Typography variant="body2">{hint}</Typography>
      </div>
    </Box>
  );
}
