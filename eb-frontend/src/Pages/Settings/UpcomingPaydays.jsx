import { Box, Typography } from "@mui/material";
import ListLine from "../../Components/ListLine";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { formatMoney, formatMoneyNoCents, shortDate } from "../../utils/common";
import {
  extraMonths,
  keepUntilExtra,
  monthlyPay,
  monthlyShortfall,
  nextPaydays,
  paydayWords,
  usualPaydays,
} from "../../utils/paydays";

/**
 * Below the pay's fields: the next paydays, the months with an extra
 * paycheque and what that means for the envelopes' budgets.
 *
 * @param {object} pay - See utils/paydays.js; its payDate is set
 * @param {number} needs - What the envelopes take a month
 */
export default function UpcomingPaydays({ pay, needs }) {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  const months = extraMonths(pay);
  return (
    <>
      <Section title="Coming up">
        {nextPaydays(pay, 3).map((day) => (
          <ListLine
            key={day.toISODate()}
            name={`${day.toLocaleString({ weekday: "short" })}, ${shortDate(day)}`}
            value={formatMoney(pay.categoryBudget || 0)}
          />
        ))}
      </Section>
      {months.length > 0 && (
        <Section
          title={`Months with ${paydayWords(pay.timeOpLength).most} paycheques`}
          note={noteText(pay, needs)}
        >
          {months.map(({ month, days }) => (
            <ListLine
              key={month.toISODate()}
              name={month.toLocaleString({ month: "long", year: "numeric" })}
              value={days.map((day) => day.day).join(", ")}
            />
          ))}
        </Section>
      )}
    </>
  );
}

function noteText(pay, needs) {
  if (!pay.categoryBudget) return null;
  const { extra } = paydayWords(pay.timeOpLength);
  const taken = formatMoneyNoCents(needs);
  if (needs > monthlyPay(pay))
    return `Your envelopes take ${taken} a month, more than this plan brings in.`;
  if (pay.payBonus)
    return `Your envelopes never count on the ${extra} one. When it comes, all of it is yours to use.`;
  const usual = formatMoneyNoCents(
    usualPaydays(pay.timeOpLength) * pay.categoryBudget,
  );
  if (monthlyShortfall(pay, needs) === 0)
    return `Your envelopes take ${taken} a month. Budget more than ${usual}, and part of each ${extra} paycheque is for the other months.`;
  const { amount, until } = keepUntilExtra(pay, needs);
  return `Other months bring ${usual} and your envelopes take ${taken}. Keep about ${formatMoneyNoCents(amount)} in Available to Budget until ${shortDate(until)}.`;
}

function Section({ title, note, children }) {
  return (
    <Box sx={{ borderTop: 1, borderColor: "divider", pt: 1.5 }}>
      <Typography component="h3" sx={{ fontWeight: "bold" }}>
        {title}
      </Typography>
      <Box
        component="ul"
        aria-label={title}
        sx={{ listStyle: "none", m: 0, p: 0 }}
      >
        {children}
      </Box>
      {note && (
        <Typography variant="body2" sx={{ mt: 1, color: "text.secondary" }}>
          {note}
        </Typography>
      )}
    </Box>
  );
}
