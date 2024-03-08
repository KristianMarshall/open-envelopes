import { fetchWrapper } from "../../utils/api";

export { default } from "./NetWorth";

export async function loader() {
  const [netWorthTransactions, netWorthCategories] = await Promise.all([
    fetchWrapper({ url: "networth" }),
    fetchWrapper({ url: "networth/category" }),
  ]);

  return { netWorthTransactions, netWorthCategories };
}
