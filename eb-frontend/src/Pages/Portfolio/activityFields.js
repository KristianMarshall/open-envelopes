// What the activity types are, which fields each one uses, the rules for a
// trade's CAD amount and the rate or fee a typed amount works out to (the
// API applies the same ones when it saves), what a trade being edited inline
// shows as its fields change, how a split's ratio is typed and shown, and
// how the phone dialog's form (text fields and dates) becomes an activity
// row. The API checks every value, so the form only reads the numbers and
// says what is missing to pick.
import { toISODate } from "../../Undo/resources/portfolioActivityColumns";
import { dateFieldsFrom } from "./activityDateTime";

/** The six kinds of activity, with the chip's colour */
export const ACTIVITY_TYPES = {
  buy: { label: "Buy", color: "primary" },
  sell: { label: "Sell", color: "warning" },
  deposit: { label: "Deposit", color: "success" },
  withdrawal: { label: "Withdrawal", color: "default" },
  dividend: { label: "Dividend", color: "info" },
  split: { label: "Split", color: "secondary" },
};

export const isTrade = (type) => type === "buy" || type === "sell";
export const isSplit = (type) => type === "split";
export const usesSecurity = (type) =>
  isTrade(type) || type === "dividend" || isSplit(type);

// What only a buy or sell has, what only a split has (its ratio, and the
// grid's Ratio column showing it), and what only an activity with a
// security has
const TRADE_FIELDS = [
  "activityQuantity",
  "activityPrice",
  "activityFee",
  "activityConversionRate",
  "activityFillTime",
  "activityNativeAmount",
];
const SPLIT_FIELDS = ["activitySplitNew", "activitySplitOld", "splitRatio"];
const SECURITY_FIELDS = ["securityID", "activityConversionMemo"];
// A split has no cash, so none of these
const CASH_FIELDS = [
  "activityAmount",
  "activityBookingDate",
  "activityConversionMemo",
];

/** Whether an activity of `type` uses `field` (the API clears the others) */
export function usesField(type, field) {
  if (TRADE_FIELDS.includes(field)) return isTrade(type);
  if (SPLIT_FIELDS.includes(field)) return isSplit(type);
  if (isSplit(type) && CASH_FIELDS.includes(field)) return false;
  if (SECURITY_FIELDS.includes(field)) return usesSecurity(type);
  return true;
}

// The largest number in a split's ratio, as the API allows
const MAX_SPLIT_SHARES = 10000;

/**
 * A split's ratio typed as "2:1", "2 for 1", "2/1" or "1:10" (new shares for
 * old), as `{ activitySplitNew, activitySplitOld }`; null when it isn't two
 * different whole numbers from 1 to 10000.
 */
export function parseSplitRatio(text) {
  const match = /^\s*(\d+)\s*(?::|\/|for)\s*(\d+)\s*$/i.exec(String(text ?? ""));
  if (!match) return null;
  const [newShares, oldShares] = [Number(match[1]), Number(match[2])];
  const valid = (number) => number >= 1 && number <= MAX_SPLIT_SHARES;
  if (!valid(newShares) || !valid(oldShares) || newShares === oldShares)
    return null;
  return { activitySplitNew: newShares, activitySplitOld: oldShares };
}

/** A split's ratio as people say it: "2 for 1"; empty without one */
export const splitRatioText = (row) =>
  row?.activitySplitNew && row?.activitySplitOld
    ? `${row.activitySplitNew} for ${row.activitySplitOld}`
    : "";

export const SPLIT_RATIO_HELP =
  "New shares for old: 2:1, or 1:10 for a reverse split. Date it on the first day it trades split.";

/**
 * An amount with the sign its type gives it: buys and withdrawals are debits
 * (negative), the rest credits. People type the number without a sign.
 */
export const signedAmount = (type, amount) =>
  type === "buy" || type === "withdrawal" ? -Math.abs(amount) : Math.abs(amount);

// Dollars to cents without floating-point noise (15 x 32.37 is
// 485.54999999999995)
const roundCents = (dollars) =>
  Math.round(Number((dollars * 100).toPrecision(12))) / 100;

// A trade's fill: the broker's fill amount, else shares x price
const tradeFill = (activity) =>
  activity.activityNativeAmount ??
  activity.activityQuantity * activity.activityPrice;

// What a trade's rate multiplies: the fill plus the fee for a buy, less it
// for a sale
function tradeBase(activity) {
  const fee = activity.activityFee ?? 0;
  const fill = tradeFill(activity);
  return activity.activityType === "buy" ? fill + fee : fill - fee;
}

/**
 * A trade's CAD amount, as the API works it out: (shares x price + fee) x
 * rate for a buy, negative; (shares x price - fee) x rate for a sale. The
 * broker's fill amount, when there is one, replaces shares x price. `rate`
 * is CAD per unit of the security's currency (1 for CAD).
 */
export function tradeAmount(activity, rate) {
  const amount = roundCents(tradeBase(activity) * rate);
  return activity.activityType === "buy" ? -amount : amount;
}

/**
 * The rate (CAD per USD) at which a USD trade comes to `amount` CAD, as the
 * API works it out: |amount| / (fill + fee) for a buy, / (fill - fee) for a
 * sale, to 6 places; null when a sale's fee leaves nothing to convert.
 */
export function rateFromAmount(activity, amount) {
  const base = tradeBase(activity);
  return base > 0 ? Math.round((Math.abs(amount) / base) * 1e6) / 1e6 : null;
}

/**
 * The fee at which a CAD trade comes to `amount`, as the API works it out:
 * |amount| - fill for a buy, fill - |amount| for a sale, in cents. Negative
 * (which the API refuses) when the amount doesn't fit shares x price.
 */
export function feeFromAmount(activity, amount) {
  const fill = tradeFill(activity);
  return roundCents(
    activity.activityType === "buy"
      ? Math.abs(amount) - fill
      : fill - Math.abs(amount),
  );
}

/**
 * The field a trade's typed amount works out, and that works the amount out
 * when it is typed instead: the rate for a USD security, the fee for a CAD
 * one
 */
export const counterpartOf = (currency) =>
  currency === "USD" ? "activityConversionRate" : "activityFee";

/** A number typed in the form; blank is null */
function readNumber(text, label) {
  const trimmed = String(text ?? "").trim();
  if (trimmed === "") return null;
  const number = Number(trimmed);
  if (!Number.isFinite(number)) throw new Error(`${label} must be a number.`);
  return number;
}

// A number typed in the form, or null while it is blank or not a number yet
const numberOrNull = (text) => {
  try {
    return readNumber(text, "");
  } catch {
    return null;
  }
};

// The form's trade as numbers, or null while shares or price is missing
function formTrade(fields) {
  const shares = numberOrNull(fields.activityQuantity);
  const price = numberOrNull(fields.activityPrice);
  if (!(shares > 0 && price > 0)) return null;
  return {
    activityType: fields.activityType,
    activityQuantity: shares,
    activityPrice: price,
    activityFee: numberOrNull(fields.activityFee),
    activityNativeAmount: numberOrNull(fields.activityNativeAmount),
  };
}

/**
 * What the form's trade works out to, for the dialog to show before it is
 * saved; null while shares, price or (for a USD security) the rate is
 * missing.
 *
 * @param {string} currency - The security's currency
 */
export function formTradeAmount(fields, currency) {
  const trade = formTrade(fields);
  const rate =
    currency === "USD" ? numberOrNull(fields.activityConversionRate) : 1;
  if (!trade || !(rate > 0)) return null;
  return tradeAmount(trade, rate);
}

/**
 * What the form's typed amount works out to, for the dialog to show: the
 * rate for a USD security, the fee for a CAD one (negative when the amount
 * doesn't fit shares x price). Null while shares, price or the amount is
 * missing.
 *
 * @param {string} currency - The security's currency
 */
export function formCounterpart(fields, currency) {
  const trade = formTrade(fields);
  const amount = numberOrNull(fields.activityAmount);
  if (!trade || !amount) return null;
  return currency === "USD"
    ? rateFromAmount(trade, amount)
    : feeFromAmount(trade, amount);
}

// What a trade's amount is worked out from (the API's AMOUNT_INPUTS)
const AMOUNT_INPUTS = [
  "activityType",
  "securityID",
  "activityQuantity",
  "activityPrice",
  "activityFee",
  "activityNativeAmount",
  "activityConversionRate",
];

const blankToNull = (value) =>
  value === "" || value === undefined ? null : value;

/**
 * Whether, in a row being edited, the amount was typed after its
 * counterpart (the rate for USD, the fee for CAD). `typed` holds when each
 * field was typed in this edit.
 */
export const amountTypedLast = (typed, currency) =>
  (typed?.activityAmount ?? 0) > (typed?.[counterpartOf(currency)] ?? 0);

/**
 * Of a trade's amount and its counterpart, the one the server works out
 * when the row is saved, so the grid doesn't send it: the counterpart after
 * a typed amount, else the amount. Null for an activity that isn't a trade
 * or whose security's currency isn't known.
 */
export function followerOf(type, currency, typed) {
  if (!isTrade(type) || !currency) return null;
  return amountTypedLast(typed, currency)
    ? counterpartOf(currency)
    : "activityAmount";
}

/**
 * What a cell of a trade being edited inline shows as the other fields
 * change, as the API will work it out on save: after a typed amount, the
 * rate (USD) or fee (CAD) it comes to; otherwise the amount, once something
 * it comes from changed (null while shares, price or a USD rate isn't known
 * yet: a new row's, or one whose date changed, which the server looks up).
 * Undefined when the cell keeps its value.
 *
 * @param {string} field - activityAmount, activityConversionRate or activityFee
 * @param {object} values - The row with its edited values
 * @param {object} original - The row before the edit
 * @param {string} currency - The security's currency
 * @param {object} typed - When each field was typed in this edit
 */
export function followingValue(field, values, original, currency, typed) {
  if (followerOf(values.activityType, currency, typed) !== field)
    return undefined;
  const trade = formTrade(values);
  const isUsd = currency === "USD";

  if (field === "activityAmount") {
    const dateChanged =
      toISODate(values.activityDate) !== toISODate(original.activityDate);
    const inputChanged = AMOUNT_INPUTS.some(
      (name) => blankToNull(values[name]) !== blankToNull(original[name]),
    );
    if (!inputChanged && !(isUsd && dateChanged) && original.activityAmount != null)
      return undefined;
    const rateKnown = !dateChanged || Boolean(typed?.activityConversionRate);
    const rate = isUsd
      ? rateKnown
        ? numberOrNull(values.activityConversionRate)
        : null
      : 1;
    return trade && rate > 0 ? tradeAmount(trade, rate) : null;
  }

  const amount = numberOrNull(values.activityAmount);
  if (!trade || !amount) return blankToNull(original[field]);
  // A rate or fee that already gives the amount stays, as on the server
  const rate = isUsd ? numberOrNull(values.activityConversionRate) : 1;
  if (
    rate > 0 &&
    tradeAmount(trade, rate) === signedAmount(values.activityType, amount)
  )
    return undefined;
  return isUsd ? rateFromAmount(trade, amount) : feeFromAmount(trade, amount);
}

const readText =(text) => String(text ?? "").trim() || null;

/**
 * The activity row the form describes. `fields` holds the form's values (the
 * numbers as text, dates as Luxon dates), `security` the chosen security and
 * `stored` the row before the edit (nothing for a new one). A
 * trade's empty amount is null, which the API works out; a typed one gets the
 * type's sign. The fields the type doesn't use are null.
 *
 * @throws {Error} With a message for the dialog when a value can't be read.
 */
export function activityFromForm(fields, security, stored) {
  const type = fields.activityType;
  if (!fields.activityDate?.isValid)
    throw new Error("Enter a valid activity date.");
  if (usesSecurity(type) && !security) throw new Error("Choose a security.");
  const ratio = isSplit(type) ? parseSplitRatio(fields.splitRatio) : null;
  if (isSplit(type) && !ratio)
    throw new Error("Enter the ratio, new shares for old, such as 2:1.");
  const amount = usesField(type, "activityAmount")
    ? readNumber(fields.activityAmount, "Amount")
    : null;
  const booking = fields.activityBookingDate;
  const row = {
    portfolioAccountID: fields.portfolioAccountID,
    activityType: type,
    ...dateFieldsFrom(fields.activityDate, stored),
    securityID: security?.securityID ?? null,
    activityQuantity: readNumber(fields.activityQuantity, "Shares"),
    activityPrice: readNumber(fields.activityPrice, "Price"),
    activitySplitNew: ratio?.activitySplitNew ?? null,
    activitySplitOld: ratio?.activitySplitOld ?? null,
    activityFee: readNumber(fields.activityFee, "Fee"),
    activityConversionRate: readNumber(
      fields.activityConversionRate,
      "USD/CAD",
    ),
    activityAmount: amount == null ? null : signedAmount(type, amount),
    activityBookingDate: booking?.isValid ? booking : null,
    activityNativeAmount: readNumber(
      fields.activityNativeAmount,
      "Broker fill amount",
    ),
    activityConversionMemo: readText(fields.activityConversionMemo),
    activityMemo: readText(fields.activityMemo),
  };
  for (const field of Object.keys(row))
    if (!usesField(type, field)) row[field] = null;
  return row;
}
