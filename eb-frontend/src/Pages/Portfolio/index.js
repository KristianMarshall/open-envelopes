import {
  mockAccounts,
  mockActivities,
  mockDividendsThisYear,
  mockHistory,
  mockHoldings,
  mockPricesAt,
} from "./mockPortfolio";

export { default } from "./Portfolio";

// MOCK-UP: phase 3 fetches these from the API
export function loader() {
  return {
    accounts: mockAccounts,
    holdings: mockHoldings,
    activities: mockActivities,
    history: mockHistory,
    dividendsThisYear: mockDividendsThisYear,
    pricesAt: mockPricesAt,
  };
}
