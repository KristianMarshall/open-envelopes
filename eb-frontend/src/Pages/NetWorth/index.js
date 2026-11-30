import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import { buildMap } from "../../utils/common";

export { default } from "./NetWorth";

export async function loader({ request }) {
  const url = new URL(request.url);
  const endDate =
    url.searchParams.get("endDate") ?? DateTime.now().toISODate(); // the browser's date, the server's clock is UTC
  const [netWorthEntries, netWorthCategories, accounts, netWorthReport, portfolioAccounts] =
    await Promise.all([
      fetchWrapper({ url: "networth" }),
      fetchWrapper({ url: "networth/category" }),
      fetchWrapper({ url: "account" }),
      fetchWrapper({
        url: "reports/networthReport",
        searchParams: { endDate },
      }),
      fetchWrapper({ url: "portfolio/accounts" }),
    ]);

  const netWorthCategoryMap = buildMap(netWorthCategories, "netWorthCatID");

  return {
    // Entries of deleted items are kept in the database but not listed
    netWorthTransactions: netWorthEntries.filter(
      (entry) => !netWorthCategoryMap[entry.netWorthCatID]?.netWorthCatDeleted,
    ),
    netWorthCategories,
    netWorthCategoryMap,
    accounts,
    netWorthReport,
    hasPortfolioLinks: portfolioAccounts.some((account) => account.netWorthCatID != null),
    endDate,
  };
}
