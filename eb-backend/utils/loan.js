// What is owed on a loan (docs/code/loans.md): from its latest check, one
// payment at a time. The browser has the same rules for its own screens and the
// sample budget: eb-frontend/src/utils/loan.js. Change both, and their tests.
const { DateTime } = require("luxon");

const toCents = (amount) => Math.round(amount * 100);

/**
 * The interest for one payment period, as a fraction of what is owed. Canadian
 * fixed rate mortgages add interest twice a year, whatever the payments; the
 * others monthly.
 */
function periodRate({ loanKind, loanRate, loanFrequency }) {
  const timesAYear = loanKind === "fixedMortgage" ? 2 : 12;
  return (
    (1 + loanRate / 100 / timesAYear) ** (timesAYear / loanFrequency) - 1
  );
}

/** The payment dates after `after` (yyyy-MM-dd), in order, without end */
function* paymentDates({ loanPayday, loanFrequency }, after) {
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
 * What is owed on `date`: from the latest entry up to it, each payment since
 * adds a period's interest and takes the payment off. A payment on the day of
 * the entry is taken to be in it already.
 *
 * @param {Object} loan - A row of the table `loan`
 * @param {{ netWorthDate: string, netWorthAmt: number }[]} entries - The
 *   item's entries, oldest first
 * @param {string} date - yyyy-MM-dd
 * @returns {number|null} In dollars, never below 0; null before the first entry
 */
function loanOwed(loan, entries, date) {
  const check = entries.findLast((entry) => entry.netWorthDate <= date);
  if (!check) return null;
  const rate = periodRate(loan);
  const payment = toCents(loan.loanPayment);
  let owed = toCents(Math.abs(check.netWorthAmt));
  for (const payday of paymentDates(loan, check.netWorthDate)) {
    if (payday > date || owed <= 0) break;
    owed = Math.max(owed + Math.round(owed * rate) - payment, 0);
  }
  return owed / 100;
}

module.exports = { periodRate, paymentDates, loanOwed };
