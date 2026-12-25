// Paydays: when the pay comes, which months have one more than usual, and what
// that means for the budget (docs/code/got-paid.md). Pure.
//
// `pay` is Available to Budget with its frequency's length:
// `{ categoryBudget, timeOpLength, payDate, payBonus }`, the average
// paycheque, the paydays a year, a payday the others are counted from (null:
// not tracked) and whether a month's extra paycheque is left out of the budget.
import { DateTime } from "luxon";
import { monthlyBudget } from "./common";

const BI_WEEKLY = 26;
const WEEKLY = 52;
const SEMI_MONTHLY = 24;
const MONTHLY = 12;

const toCents = (amount) => Math.round(amount * 100) / 100;
const asDay = (date) => DateTime.fromISO(date).startOf("day");
const monthsBetween = (from, to) =>
  (to.year - from.year) * 12 + to.month - from.month;

/** The paycheques every month has: 2 for bi-weekly, 4 for weekly */
export const usualPaydays = (timeOpLength) => Math.floor(timeOpLength / 12);

/** Whether some months have one paycheque more than the others */
export const hasExtraPaydays = (timeOpLength) =>
  timeOpLength === BI_WEEKLY || timeOpLength === WEEKLY;

/** Whether paydays can be worked out from one of them */
export const canTrackPaydays = (timeOpLength) =>
  hasExtraPaydays(timeOpLength) ||
  timeOpLength === SEMI_MONTHLY ||
  timeOpLength === MONTHLY;

/** Whether there is nothing left to put in: its amount, how often, and a payday if they are tracked */
export const isPaySetUp = ({ categoryBudget, timeOpLength, payDate }) =>
  Boolean(categoryBudget && timeOpLength) &&
  Boolean(payDate || !canTrackPaydays(timeOpLength));

/**
 * The pay as a monthly income to budget: the yearly average, or only the
 * paycheques every month has when an extra one is a bonus.
 */
export const monthlyPay = ({ categoryBudget, timeOpLength, payBonus }) =>
  payBonus && hasExtraPaydays(timeOpLength)
    ? toCents((Number(categoryBudget) || 0) * usualPaydays(timeOpLength))
    : monthlyBudget(categoryBudget, timeOpLength);

// Semi-monthly pay comes on the 1st and 15th, or the 15th and the last day;
// a payDate on a 1st means the first pair
export const isFirstAndFifteenth = (payDate) => asDay(payDate).day === 1;

function paydaysOfMonth({ timeOpLength, payDate }, month) {
  if (timeOpLength === MONTHLY)
    return [month.set({ day: Math.min(asDay(payDate).day, month.daysInMonth) })];
  return isFirstAndFifteenth(payDate)
    ? [month, month.set({ day: 15 })]
    : [month.set({ day: 15 }), month.set({ day: month.daysInMonth })];
}

/** Every payday from `from` to `to` (Luxon days, both included), in order */
export function paydaysBetween(pay, from, to) {
  if (!pay.payDate || !canTrackPaydays(pay.timeOpLength)) return [];
  const days = [];
  if (hasExtraPaydays(pay.timeOpLength)) {
    const step = 364 / pay.timeOpLength;
    const first = asDay(pay.payDate);
    // Rounded: a day can be 23 or 25 hours long
    const away = Math.round(from.diff(first, "days").days);
    let day = first.plus({ days: Math.ceil(away / step) * step });
    for (; day <= to; day = day.plus({ days: step })) days.push(day);
    return days;
  }
  let month = from.startOf("month");
  for (; month <= to; month = month.plus({ months: 1 }))
    days.push(...paydaysOfMonth(pay, month));
  return days.filter((day) => day >= from && day <= to);
}

/** The next `count` paydays, today's included */
export function nextPaydays(pay, count, today = DateTime.now()) {
  const from = today.startOf("day");
  return paydaysBetween(pay, from, from.plus({ months: count + 1 })).slice(
    0,
    count,
  );
}

/**
 * How many of this month's paydays came before the current one (the latest up
 * to `today`), leaving out those from before `payDate`. The backend has the
 * same (utils/paydays.js); this one is for the sample budget.
 */
export function paydaysBefore(pay, today) {
  if (!pay.payDate) return 0;
  const now = asDay(today);
  const first = asDay(pay.payDate);
  const from = DateTime.max(now.startOf("month"), first);
  return Math.max(paydaysBetween(pay, from, now).length - 1, 0);
}

/**
 * The months with an extra paycheque, from this one until a year on, as
 * `{ month, days }`. A month whose extra payday has passed is left out.
 */
export function extraMonths(pay, today = DateTime.now()) {
  if (!hasExtraPaydays(pay.timeOpLength)) return [];
  const from = today.startOf("month");
  const byMonth = new Map();
  for (const day of paydaysBetween(pay, from, from.plus({ months: 12 }).minus({ days: 1 }))) {
    const key = day.toFormat("yyyy-MM");
    byMonth.set(key, [...(byMonth.get(key) ?? []), day]);
  }
  return [...byMonth.values()]
    .filter(
      (days) =>
        days.length > usualPaydays(pay.timeOpLength) &&
        days.at(-1) >= today.startOf("day"),
    )
    .map((days) => ({ month: days[0].startOf("month"), days }));
}

/**
 * The payday a paycheque received on `date` belongs to, when it is its month's
 * extra one: the nearest payday (one can come a day early, or be entered
 * late). Null for any other, and when it belongs to another month.
 */
export function extraPaydayOn(pay, date) {
  if (!hasExtraPaydays(pay.timeOpLength)) return null;
  const received = asDay(date);
  const away = (day) => Math.abs(day.diff(received, "days").days);
  const [payday] = paydaysBetween(
    pay,
    received.minus({ days: 7 }),
    received.plus({ days: 7 }),
  ).sort((a, b) => away(a) - away(b));
  if (!payday?.hasSame(received, "month")) return null;
  const place = paydaysBetween(pay, payday.startOf("month"), payday).length;
  return place > usualPaydays(pay.timeOpLength) ? payday : null;
}

/**
 * What the envelopes take a month. A hidden one takes nothing: Got Paid
 * leaves it out.
 *
 * @param {object[]} envelopes - rows of the category table, the built-in and
 *   deleted ones too
 * @param {object[]} timeOptions - the frequencies
 */
export function monthlyNeeds(envelopes, timeOptions) {
  const lengths = new Map(
    timeOptions.map((option) => [option.timeOpID, option.timeOpLength]),
  );
  return toCents(
    envelopes
      .filter(isBudgeted)
      .reduce(
        (sum, one) =>
          sum + monthlyBudget(one.categoryBudget, lengths.get(one.timeOpID)),
        0,
      ),
  );
}

const BUILT_IN_GROUP = 1;
/** Whether Got Paid fills this envelope */
export const isBudgeted = (envelope) =>
  envelope.catGroupID !== BUILT_IN_GROUP &&
  !envelope.categoryHidden &&
  !envelope.categoryDeleted;

/** What the envelopes take a month over the paycheques every month has */
export const monthlyShortfall = (pay, monthlyNeeds) =>
  Math.max(
    toCents(
      monthlyNeeds - usualPaydays(pay.timeOpLength) * (pay.categoryBudget || 0),
    ),
    0,
  );

/**
 * What of an extra paycheque the coming months need, up to and including the
 * month of the next one: `{ amount, until }`, `until` that next payday.
 */
export function keepFromExtra(pay, payday, monthlyNeeds) {
  const [next] = extraMonths(pay, payday.plus({ months: 1 }).startOf("month"));
  const until = next.days.at(-1);
  return {
    amount: toCents(
      monthlyShortfall(pay, monthlyNeeds) * monthsBetween(payday, until),
    ),
    until,
  };
}

/** What to keep until the next extra paycheque, from today on */
export function keepUntilExtra(pay, monthlyNeeds, today = DateTime.now()) {
  const [next] = extraMonths(pay, today);
  if (!next) return null;
  const months = Math.max(monthsBetween(today, next.month), 1);
  return {
    amount: toCents(monthlyShortfall(pay, monthlyNeeds) * months),
    until: next.days.at(-1),
  };
}

const COUNTS = { 2: "two", 3: "three", 4: "four", 5: "five" };
const PLACES = { 3: "third", 5: "fifth" };

/** The words for a month's usual and extra paycheques: two, three and third */
export function paydayWords(timeOpLength) {
  const usual = usualPaydays(timeOpLength);
  return {
    usual: COUNTS[usual],
    most: COUNTS[usual + 1],
    extra: PLACES[usual + 1],
  };
}
