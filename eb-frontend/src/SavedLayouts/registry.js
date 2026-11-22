// The tables and charts that remember their layout on this device. Settings >
// Display lists them, so a new entry appears there by itself.
//
// A new table: a line here and `layoutId="<id>"` on its StripedDataGrid.
// A new chart switch: a line here (one per chart) and `useSavedSetting`.
export const SAVED_VIEWS = [
  { id: "dashboard", label: "Dashboard table" },
  { id: "transactions", label: "Transactions table" },
  { id: "envelopeTransfer", label: "Envelope Transfer table" },
  { id: "netWorth", label: "Net Worth table" },
  { id: "portfolioHoldings", label: "Portfolio holdings table" },
  { id: "portfolioActivity", label: "Portfolio activity table" },
  { id: "budgetConfig", label: "Budget Config table" },
  { id: "accounts", label: "Accounts table" },
  { id: "vendors", label: "Vendors table" },
  { id: "accountReportsChart", label: "Account Reports charts" },
  { id: "netWorthChart", label: "Net Worth chart" },
  { id: "portfolioChart", label: "Portfolio chart" },
];
