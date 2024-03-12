import { fetchWrapper } from "../../utils/api";
import { buildMap } from "../../utils/common";

export { default } from "./NetWorth";

export async function loader() {
  const [netWorthTransactions, netWorthCategories] = await Promise.all([
    fetchWrapper({ url: "networth" }),
    fetchWrapper({ url: "networth/category" }),
  ]);

  const netWorthCategoryMap = buildMap(netWorthCategories, "netWorthCatID");

  return { netWorthTransactions, netWorthCategories, netWorthCategoryMap };
}
