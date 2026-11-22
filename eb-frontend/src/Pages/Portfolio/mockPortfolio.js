// MOCK-UP DATA for the Portfolio page (docs/plans/portfolio-tracker.md).
// Phase 3 replaces this module with the page's loader and the API's numbers;
// nothing here is computed the way the backend will (no average cost from
// the trade log, no stored prices). Values are in CAD unless a field says
// otherwise.

export const mockAccounts = [
  {
    portfolioAccountID: 1,
    portfolioAccountName: "TFSA",
    netWorthItem: "TFSA",
    cash: 212.45,
  },
  {
    portfolioAccountID: 2,
    portfolioAccountName: "RRSP",
    netWorthItem: "RRSP",
    cash: 488.1,
  },
  {
    portfolioAccountID: 3,
    portfolioAccountName: "Non-registered",
    netWorthItem: null,
    cash: 1034.87,
  },
];

export const mockUsdCad = 1.3975;

// Shares, the average cost per share in the security's own currency and in
// CAD (at the trades' rates), today's price and yesterday's close
const positions = [
  {
    id: 1,
    portfolioAccountID: 1,
    symbol: "XEQT.TO",
    name: "iShares Core Equity ETF Portfolio",
    currency: "CAD",
    shares: 410,
    avgCost: 27.85,
    costCad: 11418.5,
    price: 34.12,
    prevClose: 33.98,
  },
  {
    id: 2,
    portfolioAccountID: 1,
    symbol: "VFV.TO",
    name: "Vanguard S&P 500 Index ETF",
    currency: "CAD",
    shares: 95,
    avgCost: 118.4,
    costCad: 11248,
    price: 152.36,
    prevClose: 151.44,
  },
  {
    id: 3,
    portfolioAccountID: 2,
    symbol: "XEQT.TO",
    name: "iShares Core Equity ETF Portfolio",
    currency: "CAD",
    shares: 620,
    avgCost: 29.1,
    costCad: 18042,
    price: 34.12,
    prevClose: 33.98,
  },
  {
    id: 4,
    portfolioAccountID: 2,
    symbol: "ZAG.TO",
    name: "BMO Aggregate Bond Index ETF",
    currency: "CAD",
    shares: 300,
    avgCost: 13.95,
    costCad: 4185,
    price: 13.62,
    prevClose: 13.64,
  },
  {
    id: 5,
    portfolioAccountID: 3,
    symbol: "AAPL",
    name: "Apple Inc.",
    currency: "USD",
    shares: 25,
    avgCost: 168.2,
    costCad: 5676.75,
    price: 231.5,
    prevClose: 233.48,
  },
  {
    id: 6,
    portfolioAccountID: 3,
    symbol: "MSFT",
    name: "Microsoft Corporation",
    currency: "USD",
    shares: 12,
    avgCost: 352.0,
    costCad: 5744.64,
    price: 418.2,
    prevClose: 413.65,
  },
];

const rateOf = (currency) => (currency === "USD" ? mockUsdCad : 1);

/** Each position with its value and gain in CAD */
export const mockHoldings = positions.map((position) => {
  const rate = rateOf(position.currency);
  const value = position.shares * position.price * rate;
  const dayChange =
    position.shares * (position.price - position.prevClose) * rate;
  return {
    ...position,
    value,
    dayChange,
    dayChangePct: (position.price / position.prevClose - 1) * 100,
    gain: value - position.costCad,
    gainPct: (value / position.costCad - 1) * 100,
  };
});

/**
 * The holdings grid's rows: the positions, largest first, then one cash row
 * per account, so the grid's total is the accounts' total value
 */
export const mockHoldingRows = [
  ...[...mockHoldings].sort((a, b) => b.value - a.value),
  ...mockAccounts.map((account) => ({
    id: `cash-${account.portfolioAccountID}`,
    isCash: true,
    portfolioAccountID: account.portfolioAccountID,
    symbol: "Cash",
    name: "CAD",
    value: account.cash,
  })),
];

export const mockActivities = [
  {
    id: 1,
    date: "2026-11-14",
    portfolioAccountID: 1,
    type: "buy",
    symbol: "XEQT.TO",
    currency: "CAD",
    shares: 15,
    price: 33.8,
    rate: 1,
    fee: 0,
    amount: -507.0,
    memo: "",
  },
  {
    id: 2,
    date: "2026-11-13",
    portfolioAccountID: 1,
    type: "deposit",
    amount: 500,
    memo: "Monthly contribution",
  },
  {
    id: 3,
    date: "2026-11-07",
    portfolioAccountID: 3,
    type: "dividend",
    symbol: "MSFT",
    currency: "USD",
    rate: 1.3962,
    amount: 10.88,
    memo: "",
  },
  {
    id: 4,
    date: "2026-10-28",
    portfolioAccountID: 2,
    type: "buy",
    symbol: "ZAG.TO",
    currency: "CAD",
    shares: 40,
    price: 13.71,
    rate: 1,
    fee: 4.95,
    amount: -553.35,
    memo: "",
  },
  {
    id: 5,
    date: "2026-10-27",
    portfolioAccountID: 2,
    type: "deposit",
    amount: 1000,
    memo: "",
  },
  {
    id: 6,
    date: "2026-10-15",
    portfolioAccountID: 1,
    type: "buy",
    symbol: "VFV.TO",
    currency: "CAD",
    shares: 3,
    price: 149.9,
    rate: 1,
    fee: 0,
    amount: -449.7,
    memo: "",
  },
  {
    id: 7,
    date: "2026-10-14",
    portfolioAccountID: 1,
    type: "deposit",
    amount: 500,
    memo: "Monthly contribution",
  },
  {
    id: 8,
    date: "2026-09-30",
    portfolioAccountID: 2,
    type: "dividend",
    symbol: "XEQT.TO",
    currency: "CAD",
    rate: 1,
    amount: 61.38,
    memo: "",
  },
  {
    id: 9,
    date: "2026-09-30",
    portfolioAccountID: 1,
    type: "dividend",
    symbol: "XEQT.TO",
    currency: "CAD",
    rate: 1,
    amount: 40.59,
    memo: "",
  },
  {
    id: 10,
    date: "2026-08-15",
    portfolioAccountID: 3,
    type: "dividend",
    symbol: "AAPL",
    currency: "USD",
    rate: 1.3788,
    amount: 8.96,
    memo: "",
  },
  {
    id: 11,
    date: "2026-06-03",
    portfolioAccountID: 3,
    type: "sell",
    symbol: "AAPL",
    currency: "USD",
    shares: 5,
    price: 214.1,
    rate: 1.3702,
    fee: 9.99,
    amount: 1453.08,
    memo: "Trimmed",
  },
  {
    id: 12,
    date: "2026-03-02",
    portfolioAccountID: 2,
    type: "withdrawal",
    amount: -250,
    memo: "",
  },
  {
    id: 13,
    date: "2025-12-29",
    portfolioAccountID: 1,
    type: "dividend",
    symbol: "XEQT.TO",
    currency: "CAD",
    rate: 1,
    amount: 38.12,
    memo: "",
  },
  {
    id: 14,
    date: "2025-09-12",
    portfolioAccountID: 3,
    type: "buy",
    symbol: "MSFT",
    currency: "USD",
    shares: 12,
    price: 352.0,
    rate: 1.36,
    fee: 9.99,
    amount: -5758.23,
    memo: "",
  },
  {
    id: 15,
    date: "2025-09-10",
    portfolioAccountID: 3,
    type: "deposit",
    amount: 6000,
    memo: "Bonus",
  },
  {
    id: 16,
    date: "2025-02-18",
    portfolioAccountID: 3,
    type: "buy",
    symbol: "AAPL",
    currency: "USD",
    shares: 30,
    price: 168.2,
    rate: 1.35,
    fee: 9.99,
    amount: -6825.4,
    memo: "",
  },
];

/** Dividends received this year, in CAD */
export const mockDividendsThisYear = mockActivities
  .filter(
    (activity) => activity.type === "dividend" && activity.date >= "2026-01-01",
  )
  .reduce((sum, activity) => sum + activity.amount, 0);

/** An account's value today: its holdings plus its cash */
export const accountValue = (accountID) =>
  mockHoldings
    .filter((holding) => holding.portfolioAccountID === accountID)
    .reduce((sum, holding) => sum + holding.value, 0) +
  mockAccounts.find((account) => account.portfolioAccountID === accountID).cash;

// Month ends from November 2024 to today, each account growing towards its
// value today with a little wobble (made up, but shaped like a market)
const MONTHS = 25;
export const mockHistory = Array.from({ length: MONTHS }, (_, index) => {
  const monthsAgo = MONTHS - 1 - index;
  // Month ends, then today
  const date =
    monthsAgo === 0
      ? new Date(2026, 10, 21)
      : new Date(2026, 11 - monthsAgo, 0);
  const point = { date };
  mockAccounts.forEach((account, accountIndex) => {
    const today = accountValue(account.portfolioAccountID);
    const trend = 1 - monthsAgo * (0.022 + accountIndex * 0.004);
    const wobble = 1 + 0.025 * Math.sin(index / 1.7 + accountIndex);
    point[`account${account.portfolioAccountID}`] =
      monthsAgo === 0 ? today : Math.max(today * trend * wobble, 0);
  });
  return point;
});

export const mockPricesAt = "Nov 21, 4:00 PM";
