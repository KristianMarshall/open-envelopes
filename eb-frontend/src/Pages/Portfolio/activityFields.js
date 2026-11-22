// What the activity types are, which fields each one uses, the CAD amount
// rules the page shows (the API applies the same ones when it saves), and how
// the phone dialog's form (text fields and dates) becomes an activity row.
// The API checks every value, so the form only reads the numbers and says
// what is missing to pick.

/** The five kinds of activity, with the chip's colour */
export const ACTIVITY_TYPES = {
  buy: { label: "Buy", color: "primary" },
  sell: { label: "Sell", color: "warning" },
  deposit: { label: "Deposit", color: "success" },
  withdrawal: { label: "Withdrawal", color: "default" },
  dividend: { label: "Dividend", color: "info" },
};

export const isTrade = (type) => type === "buy" || type === "sell";
export const usesSecurity = (type) => isTrade(type) || type === "dividend";

// What only a buy or sell has, and what only an activity with a security has
const TRADE_FIELDS = [
  "activityQuantity",
  "activityPrice",
  "activityFee",
  "activityConversionRate",
  "activityFillTime",
  "activityNativeAmount",
];
const SECURITY_FIELDS = ["securityID", "activityConversionMemo"];

/** Whether an activity of `type` uses `field` (the API clears the others) */
export function usesField(type, field) {
  if (TRADE_FIELDS.includes(field)) return isTrade(type);
  if (SECURITY_FIELDS.includes(field)) return usesSecurity(type);
  return true;
}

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

/**
 * A trade's CAD amount, as the API works it out: (shares x price + fee) x
 * rate for a buy, negative; (shares x price - fee) x rate for a sale. The
 * broker's fill amount, when there is one, replaces shares x price. `rate`
 * is CAD per unit of the security's currency (1 for CAD).
 */
export function tradeAmount(activity, rate) {
  const fill =
    activity.activityNativeAmount ??
    activity.activityQuantity * activity.activityPrice;
  const fee = activity.activityFee ?? 0;
  return activity.activityType === "buy"
    ? -roundCents((fill + fee) * rate)
    : roundCents((fill - fee) * rate);
}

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

/**
 * What the form's trade works out to, for the dialog to show before it is
 * saved; null while shares, price or (for a USD security) the rate is
 * missing.
 *
 * @param {string} currency - The security's currency
 */
export function formTradeAmount(fields, currency) {
  const shares = numberOrNull(fields.activityQuantity);
  const price = numberOrNull(fields.activityPrice);
  const rate =
    currency === "USD" ? numberOrNull(fields.activityConversionRate) : 1;
  if (!(shares > 0 && price > 0 && rate > 0)) return null;
  return tradeAmount(
    {
      activityType: fields.activityType,
      activityQuantity: shares,
      activityPrice: price,
      activityFee: numberOrNull(fields.activityFee),
      activityNativeAmount: numberOrNull(fields.activityNativeAmount),
    },
    rate,
  );
}

const readText = (text) => String(text ?? "").trim() || null;

/**
 * The activity row the form describes. `fields` holds the form's values (the
 * numbers as text, dates as Luxon dates), `security` the chosen security. A
 * trade's empty amount is null, which the API works out; a typed one gets the
 * type's sign. The fields the type doesn't use are null.
 *
 * @throws {Error} With a message for the dialog when a value can't be read.
 */
export function activityFromForm(fields, security) {
  const type = fields.activityType;
  if (!fields.activityDate?.isValid)
    throw new Error("Enter a valid activity date.");
  if (usesSecurity(type) && !security) throw new Error("Choose a security.");
  const amount = readNumber(fields.activityAmount, "Amount");
  const booking = fields.activityBookingDate;
  const row = {
    portfolioAccountID: fields.portfolioAccountID,
    activityType: type,
    activityDate: fields.activityDate,
    securityID: security?.securityID ?? null,
    activityQuantity: readNumber(fields.activityQuantity, "Shares"),
    activityPrice: readNumber(fields.activityPrice, "Price"),
    activityFee: readNumber(fields.activityFee, "Fee"),
    activityConversionRate: readNumber(
      fields.activityConversionRate,
      "USD/CAD",
    ),
    activityAmount: amount == null ? null : signedAmount(type, amount),
    activityBookingDate: booking?.isValid ? booking : null,
    activityFillTime: readText(fields.activityFillTime),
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
