import { useState } from "react";
import { Box, Button, Typography } from "@mui/material";
import { DateTime } from "luxon";
import { Link } from "react-router";
import ExtraPaychequeChoice from "../../Components/ExtraPaychequeChoice";
import ListLine from "../../Components/ListLine";
import RowEditDialog from "../../Components/RowEditDialog";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { formatMoney } from "../../utils/common";
import { extraMonths, nextPaydays, paydayWords } from "../../utils/paydays";

const longDay = (day) =>
  day.toLocaleString({ weekday: "long", month: "long", day: "numeric" });

/**
 * Asked once, after a paycheque, in a budget whose paydays aren't tracked:
 * whether this is the regular payday, and what an extra paycheque is for.
 *
 * @param {object} pay - See utils/paydays.js, with `payDate` this paycheque's
 * @param {string} frequency - The frequency's name
 * @param {number} received
 * @param {(payBonus: boolean) => Promise} onKeep
 * @param {() => void} onChangePay - On the way to Budget Config
 */
export default function PaydayDialog({
  pay,
  frequency,
  received,
  onKeep,
  onChangePay,
  onClose,
}) {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  const [payBonus, setPayBonus] = useState(Boolean(pay.payBonus));
  const [next] = nextPaydays(pay, 1, DateTime.now().plus({ days: 1 }));
  const [extraMonth] = extraMonths(pay);
  return (
    <RowEditDialog
      title="Is this your regular payday?"
      saveLabel="Yes, keep track"
      cancelLabel="Not now"
      onSave={() => onKeep(payBonus)}
      onClose={onClose}
    >
      <Box sx={{ textAlign: "center" }}>
        <Typography variant="h5" component="p">
          {formatMoney(received)}
        </Typography>
        <Typography sx={{ color: "text.secondary" }}>
          received {longDay(DateTime.fromISO(pay.payDate))}
        </Typography>
      </Box>
      <Box
        component="ul"
        aria-label="Your paydays"
        sx={{ listStyle: "none", m: 0, p: 0 }}
      >
        <ListLine name="You are paid" value={frequency} />
        <ListLine name="Next payday" value={longDay(next)} />
        <ListLine
          name={`Next month with ${paydayWords(pay.timeOpLength).most}`}
          value={extraMonth.month.toLocaleString({ month: "long" })}
        />
      </Box>
      <ExtraPaychequeChoice
        pay={{ ...pay, payBonus }}
        onChange={setPayBonus}
        now={Boolean(pay.payBonus)}
      />
      <Button
        component={Link}
        nativeButton={false}
        to="/settings/budget"
        onClick={onChangePay}
      >
        Change my pay or dates
      </Button>
    </RowEditDialog>
  );
}
