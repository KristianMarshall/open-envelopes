// What the Loans list and a loan's own view say (Loans.jsx, LoanDetails.jsx,
// LoanCheckDialog.jsx), from the balance that utils/loan.js works out.
import { DateTime } from "luxon";
import { loanStatus } from "../../utils/loan";
import { formatMoney, formatMoneyNoCents, shortDate } from "../../utils/common";

/**
 * Where each loan stands on `today` (or another day, for a check): `{ loan, status }`, by the loans' order.
 * `status` is loanStatus's, null for a loan without an entry yet.
 */
export function loansToday(loans, entries, today) {
  // The order the server works with: by date, then the later one entered
  const sorted = entries.toSorted(
    (a, b) =>
      a.netWorthDate.localeCompare(b.netWorthDate) ||
      a.netWorthID - b.netWorthID,
  );
  return loans.map((loan) => ({
    loan,
    status: loanStatus(
      loan,
      sorted.filter((entry) => entry.netWorthCatID === loan.netWorthCatID),
      today,
    ),
  }));
}

export function checkedText({ checkedDate, lastPayment }, today) {
  const checked = `checked ${checkedDate === today ? "today" : shortDate(checkedDate)}`;
  // Without a payment since, it is still the balance that was entered
  return lastPayment
    ? `Worked out by the app, ${checked}`
    : `C${checked.slice(1)}`;
}

/**
 * What a check found: how far the lender's number (`said`) is from the app's.
 * More than half a payment is a lot, whatever the size of the loan.
 */
export function checkResult(said, owed, payment) {
  const difference = Math.round((said - owed) * 100) / 100;
  if (difference === 0)
    return { title: "Exactly the same.", hint: "Saving it notes the check." };
  return {
    title: `${formatMoney(Math.abs(difference))} ${difference < 0 ? "less" : "more"} than the app worked out.`,
    hint:
      Math.abs(difference) > payment / 2
        ? "That is a lot. Did the rate or the payment change? You can change them under Edit loan. The app carries on from your number."
        : "A small difference is normal. The app carries on from your number.",
  };
}

/** What the slider offers on top of a payment: ten steps */
export const extraStep = (payment) => (payment < 500 ? 10 : 50);

const count = (number, word) =>
  number === 0 ? "" : `${number} ${word}${number === 1 ? "" : "s"}`;

/**
 * How much sooner a loan is paid off with more on each payment. `usual` and
 * `faster` are loanPayoff's answers, null when it is never paid off.
 *
 * @returns {{ title: string, hint: string }}
 */
export function soonerText(usual, faster) {
  if (!faster)
    return { title: "Still never paid off", hint: "It takes more than this." };
  if (!usual)
    return {
      title: `Paid off around ${DateTime.fromISO(faster.date).toFormat("LLLL yyyy")}`,
      hint: "instead of never",
    };
  const months = Math.round(
    DateTime.fromISO(usual.date).diff(DateTime.fromISO(faster.date), "months")
      .months,
  );
  const span = [count(Math.floor(months / 12), "year"), count(months % 12, "month")]
    .filter(Boolean)
    .join(" ");
  return {
    title: span ? `${span} sooner` : "Less than a month sooner",
    hint: `and ${formatMoneyNoCents(Math.round(usual.interest - faster.interest))} less interest`,
  };
}
