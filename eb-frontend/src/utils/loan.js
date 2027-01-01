// What is owed on a loan (docs/code/loans.md): from its latest check, one
// payment at a time. The server has the same rules for the Net Worth report:
// eb-backend/utils/loan.js. Change both, and their tests. Pages use
// `loanStatus` and `loanPayoff`.
import { DateTime } from "luxon";

const toCents = (amount) => Math.round(amount * 100);

/**
 * The interest for one payment period, as a fraction of what is owed. Canadian
 * fixed rate mortgages add interest twice a year, whatever the payments; the
 * others monthly.
 */
export function periodRate({ loanKind, loanRate, loanFrequency }) {
  const timesAYear = loanKind === "fixedMortgage" ? 2 : 12;
  return (
    (1 + loanRate / 100 / timesAYear) ** (timesAYear / loanFrequency) - 1
  );
}

/** The payment dates after `after` (yyyy-MM-dd), in order, without end */
export function* paymentDates({ loanPayday, loanFrequency }, after) {
  const payday = DateTime.fromISO(loanPayday, { zone: "utc" });
  const start = DateTime.fromISO(after, { zone: "utc" });

  // Weekly and every two weeks: every 7 or 14 days from the payday, both ways
  if (loanFrequency === 52 || loanFrequency === 26) {
    const step = 364 / loanFrequency;
    let count = Math.floor(start.diff(payday, "days").days / step) + 1;
    for (;;) yield payday.plus({ days: step * count++ }).toISODate();
  }

  // Monthly: the payday's day, or a short month's last. Twice a month: also
  // 15 days before or after it
  const days = [payday.day];
  if (loanFrequency === 24)
    days.push(payday.day > 15 ? payday.day - 15 : payday.day + 15);
  days.sort((a, b) => a - b);
  for (
    let month = start.startOf("month");
    ;
    month = month.plus({ months: 1 })
  )
    for (const day of days) {
      const date = month
        .set({ day: Math.min(day, month.daysInMonth) })
        .toISODate();
      if (date > after) yield date;
    }
}

/**
 * Where a loan stands on `date`: from the latest entry up to it, each payment
 * since adds a period's interest and takes the payment off. A payment on the
 * day of the entry is taken to be in it already.
 *
 * @param {object} loan - A row of the table `loan`
 * @param {{ netWorthDate: string, netWorthAmt: number }[]} entries - The
 *   item's entries, oldest first
 * @param {string} date - yyyy-MM-dd
 * @returns {{ owed: number, checkedDate: string, lastPayment: { date: string,
 *   interest: number, principal: number } | null } | null} In dollars; null
 *   before the first entry. `lastPayment` is the latest since the entry
 */
export function loanStatus(loan, entries, date) {
  const check = entries.findLast((entry) => entry.netWorthDate <= date);
  if (!check) return null;
  const rate = periodRate(loan);
  const payment = toCents(loan.loanPayment);
  let owed = toCents(Math.abs(check.netWorthAmt));
  let lastPayment = null;
  for (const payday of paymentDates(loan, check.netWorthDate)) {
    if (payday > date || owed <= 0) break;
    const interest = Math.round(owed * rate);
    const left = Math.max(owed + interest - payment, 0);
    lastPayment = {
      date: payday,
      interest: interest / 100,
      principal: (owed - left) / 100,
    };
    owed = left;
  }
  return { owed: owed / 100, checkedDate: check.netWorthDate, lastPayment };
}

// A loan that takes longer than this is as good as never paid off
const MAX_YEARS = 100;

/**
 * When what is owed will be paid off, with `extra` on top of every payment.
 *
 * @param {object} loan - A row of the table `loan`
 * @param {number} owed - In dollars, on `date`
 * @param {string} date - yyyy-MM-dd; payments after it count
 * @returns {{ date: string, payments: number, interest: number } | null} The
 *   last payment's date, how many there are and their interest in all; null
 *   when the payments never pay it off (they don't cover the interest)
 */
export function loanPayoff(loan, owed, date, extra = 0) {
  const rate = periodRate(loan);
  const payment = toCents(loan.loanPayment + extra);
  let left = toCents(owed);
  let payments = 0;
  let interest = 0;
  while (left > 0) {
    const added = Math.round(left * rate);
    if (added >= payment || payments >= MAX_YEARS * loan.loanFrequency)
      return null;
    interest += added;
    left += added - payment;
    payments += 1;
  }
  let last = date;
  const dates = paymentDates(loan, date);
  for (let count = 0; count < payments; count++) last = dates.next().value;
  return { date: last, payments, interest: interest / 100 };
}
