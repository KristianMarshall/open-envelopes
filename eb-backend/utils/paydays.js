// Which of this month's paydays passed before the current one, for Got Paid
// (AutoCatTrans.sql). The browser has the rest of the payday rules, and the
// same count for the sample budget: eb-frontend/src/utils/paydays.js.
const { DateTime } = require("luxon");

/** The paydays from `payDate` on, in the month of `today` and up to it */
function paydaysSoFar(payDate, timeOpLength, today) {
  const first = DateTime.fromISO(payDate, { zone: "utc" });
  const now = DateTime.fromISO(today, { zone: "utc" });
  const month = now.startOf("month");
  const sinceFirst = (days) => days.filter((day) => day >= first && day <= now);

  // Weekly and bi-weekly: every 7 or 14 days from payDate
  if (timeOpLength === 52 || timeOpLength === 26) {
    const step = 364 / timeOpLength;
    const passed = Math.ceil(month.diff(first, "days").days / step);
    const days = [];
    for (let i = Math.max(passed, 0); ; i++) {
      const day = first.plus({ days: i * step });
      if (day > now) return days;
      days.push(day);
    }
  }
  // Semi-monthly: the 1st and 15th when payDate is a 1st, else the 15th and
  // the last day
  if (timeOpLength === 24)
    return sinceFirst([
      first.day === 1 ? month : month.endOf("month").startOf("day"),
      month.set({ day: 15 }),
    ]);
  return [];
}

/**
 * How many of this month's paydays came before the current one, the latest up
 * to `today`: a Got Paid that wasn't made on one of them isn't still to come.
 * Paydays before `payDate`, where tracking starts, don't count.
 *
 * @param {{ payDate: string|null, timeOpLength: number|null }} pay
 * @param {string} today - yyyy-MM-dd
 */
function paydaysBefore({ payDate, timeOpLength }, today) {
  if (!payDate) return 0;
  return Math.max(paydaysSoFar(payDate, timeOpLength, today).length - 1, 0);
}

module.exports = { paydaysBefore };
