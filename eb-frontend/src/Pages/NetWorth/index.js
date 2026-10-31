import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import {
  buildMap,
  combineCommonObjects,
  padDateArray,
} from "../../utils/common";

export { default } from "./NetWorth";

export async function loader({ request }) {
  const url = new URL(request.url);
  const endDate = url.searchParams.get("endDate");
  const [netWorthTransactions, netWorthCategories, netWorthReport] =
    await Promise.all([
      fetchWrapper({ url: "networth" }),
      fetchWrapper({ url: "networth/category" }),
      fetchWrapper({
        url: "reports/networthReport",
        searchParams: { endDate },
      }),
    ]);

  const netWorthCategoryMap = buildMap(netWorthCategories, "netWorthCatID");

  let paddedNetWorthReport = padDateArray(
    combineCommonObjects(netWorthReport, "date", "netWorthCatID"),
    "date",
    endDate
      ? DateTime.fromISO(endDate).startOf("month")
      : DateTime.now().startOf("month"),
  );

  return {
    netWorthTransactions,
    netWorthCategories,
    netWorthCategoryMap,
    paddedNetWorthReport,
    endDate,
  };
}
