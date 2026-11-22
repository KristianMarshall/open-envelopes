// The activity form keeps entered decimals as text until it builds the API row.
export const activityLabels = {
  buy: "Buy",
  sell: "Sell",
  deposit: "Deposit",
  withdrawal: "Withdrawal",
  dividend: "Dividend",
};

export function readDecimal(text, label, places) {
  text = String(text ?? "").trim();
  if (!text) return null;
  const decimal = new RegExp(`^[+-]?(?:\\d+(?:\\.\\d{0,${places}})?|\\.\\d{1,${places}})$`);
  if (!decimal.test(text) || !Number.isFinite(Number(text)))
    throw new Error(`${label} must be a number with up to ${places} decimal places.`);
  return Number(text);
}

export function activityBody(fields, security) {
  const { activityType: type, activityDate: date, activityBookingDate: booking } = fields;
  const trade = type === "buy" || type === "sell";
  const needsSecurity = trade || type === "dividend";
  const debit = type === "buy" || type === "withdrawal";
  const amount = readDecimal(fields.activityAmount, "Booked CAD amount", 2);
  const shares = trade ? readDecimal(fields.activityQuantity, "Shares", 6) : null;
  const price = trade ? readDecimal(fields.activityPrice, "Fill price", 4) : null;
  const fee = needsSecurity ? readDecimal(fields.activityFee, "Fee", 2) : null;
  const gross = needsSecurity ? readDecimal(fields.activityNativeAmount, "Gross native amount", 4) : null;
  const rate = needsSecurity ? readDecimal(fields.activityConversionRate, "Conversion rate", 6) : null;
  if (!fields.portfolioAccountID) throw new Error("Choose an investment account.");
  if (!date?.isValid) throw new Error("Enter a valid activity date.");
  if (needsSecurity && !security) throw new Error("Choose a security.");
  if (trade && (!(shares > 0) || !(price > 0))) throw new Error("Enter positive shares and a positive fill price.");
  if (fee < 0 || (gross != null && gross <= 0) || (rate != null && rate <= 0))
    throw new Error("Enter positive amounts and rates and a nonnegative fee.");
  if (amount == null && (!needsSecurity || (security.securityCurrency === "CAD" && !trade && gross == null)))
    throw new Error("Enter the booked CAD amount.");
  if (amount != null && (debit ? amount >= 0 : amount <= 0))
    throw new Error(debit ? "Enter a negative CAD debit." : "Enter a positive CAD credit.");
  if (booking && (!booking.isValid || booking.toISODate() < date.toISODate()))
    throw new Error("CAD booking date cannot precede the activity date and must be valid.");
  if (booking && amount == null && security.securityCurrency === "USD")
    throw new Error("Enter the booked CAD amount before setting its booking date.");
  return {
    portfolioAccountID: fields.portfolioAccountID,
    activityType: type,
    activityDate: date.toISODate(),
    activityBookingDate: booking?.toISODate() ?? null,
    securityID: needsSecurity ? security.securityID : null,
    activityQuantity: shares,
    activityPrice: price,
    activityFee: fee,
    activityNativeAmount: gross,
    activityConversionRate: rate,
    activityConversionMemo: needsSecurity ? fields.activityConversionMemo?.trim() || null : null,
    activityFillTime: trade ? fields.activityFillTime?.trim() || null : null,
    activityMemo: fields.activityMemo?.trim() || null,
    activityAmount: amount,
  };
}
