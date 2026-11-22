// What the activity types are, and how the phone dialog's form (text fields
// and dates) becomes an activity row. The API checks every value, so the form
// only reads the numbers and says what is missing to pick.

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
export const isDebit = (type) => type === "buy" || type === "withdrawal";

/** A number typed in the form; blank is null */
function readNumber(text, label) {
  const trimmed = String(text ?? "").trim();
  if (trimmed === "") return null;
  const number = Number(trimmed);
  if (!Number.isFinite(number)) throw new Error(`${label} must be a number.`);
  return number;
}

const readText = (text) => String(text ?? "").trim() || null;

/**
 * The activity row the form describes. `fields` holds the form's values (the
 * numbers as text, dates as Luxon dates), `security` the chosen security.
 *
 * @throws {Error} With a message for the dialog when a value can't be read.
 */
export function activityFromForm(fields, security) {
  const type = fields.activityType;
  if (!fields.activityDate?.isValid)
    throw new Error("Enter a valid activity date.");
  if (usesSecurity(type) && !security) throw new Error("Choose a security.");
  const booking = fields.activityBookingDate;
  return {
    portfolioAccountID: fields.portfolioAccountID,
    activityType: type,
    activityDate: fields.activityDate,
    securityID: usesSecurity(type) ? security.securityID : null,
    activityQuantity: readNumber(fields.activityQuantity, "Shares"),
    activityPrice: readNumber(fields.activityPrice, "Fill price"),
    activityFee: readNumber(fields.activityFee, "Fee"),
    activityNativeAmount: readNumber(
      fields.activityNativeAmount,
      "Broker fill amount",
    ),
    activityFillTime: readText(fields.activityFillTime),
    activityAmount: readNumber(fields.activityAmount, "CAD amount"),
    activityBookingDate: booking?.isValid ? booking : null,
    activityConversionRate: readNumber(
      fields.activityConversionRate,
      "Conversion rate",
    ),
    activityConversionMemo: readText(fields.activityConversionMemo),
    activityMemo: readText(fields.activityMemo),
  };
}
