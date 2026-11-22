// Calculates the CAD ledger for one portfolio account at a date cutoff.
const ApiError = require("./ApiError");

const micros = (quantity) => Math.round(quantity * 1e6);
const cents = (amount) => Math.round(amount * 100);

function orderedActivities(activities) {
  return Map.groupBy(activities.toSorted((a, b) => a.activityDate.localeCompare(b.activityDate) || a.activityID - b.activityID), (row) => row.activityDate);
}

function* inFillOrder(activities) {
  for (const rows of orderedActivities(activities).values()) {
    const timed = rows.filter((row) => row.activityFillTime).toSorted((a, b) => Date.parse(a.activityFillTime) - Date.parse(b.activityFillTime) || a.activityID - b.activityID);
    let index = 0;
    for (const row of rows) yield row.activityFillTime ? timed[index++] : row;
  }
}

function portfolioAt(activities, cutoff, prices = new Map(), usdCad = null) {
  const positions = new Map();
  const realized = {};
  const dividends = {};
  let cash = 0;
  let complete = true;

  for (const activity of inFillOrder(activities)) {
    if (activity.activityDate > cutoff) break;
    const { activityType: type, securityID, activityDate: date } = activity;
    const bookingDate = activity.activityBookingDate ?? date;
    const booked = activity.activityAmount != null && bookingDate <= cutoff;
    const amount = booked ? cents(activity.activityAmount) : null;
    if (!booked) complete = false;
    else cash += amount;

    const year = date.slice(0, 4);
    if (type === "dividend" && booked) dividends[year] = (dividends[year] ?? 0) + amount;
    if (type !== "buy" && type !== "sell") continue;
    const quantity = micros(activity.activityQuantity);
    const position = positions.get(securityID) ?? { shares: 0, cost: 0, currency: activity.securityCurrency };
    if (type === "buy") {
      position.shares += quantity;
      position.cost = position.cost == null || !booked ? null : position.cost - amount;
    } else {
      if (quantity > position.shares) throw new ApiError(400, "A sale would exceed shares held on its trade date.");
      const costSold = position.cost == null ? null : position.cost * quantity / position.shares;
      if (booked && costSold != null) realized[year] = (realized[year] ?? 0) + amount - costSold;
      position.shares -= quantity;
      position.cost = position.shares === 0 ? 0 : costSold == null ? null : position.cost - costSold;
    }
    positions.set(securityID, position);
  }

  const holdings = [...positions].filter(([, row]) => row.shares > 0).map(([securityID, row]) => {
    const shares = row.shares / 1e6;
    const rate = row.currency === "USD" ? usdCad : 1;
    const price = prices.get(securityID) ?? null;
    const value = price == null || rate == null ? null : cents(shares * price * rate) / 100;
    if (value == null) complete = false;
    return { securityID, shares, currency: row.currency, price, cost: row.cost == null ? null : row.cost / 100, value };
  });
  const inDollars = (totals) => Object.fromEntries(Object.entries(totals).map(([year, amount]) => [year, Math.round(amount) / 100]));
  return {
    cash: cash / 100,
    holdings,
    value: complete ? (cash + holdings.reduce((sum, row) => sum + cents(row.value), 0)) / 100 : null,
    realized: inDollars(realized),
    dividends: inDollars(dividends),
  };
}

module.exports = { portfolioAt };
