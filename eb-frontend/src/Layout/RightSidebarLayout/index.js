import { fetchWrapper } from "../../utils/api";

export { default } from "./RightSidebarLayout";

export async function loader() {
  const [accounts, categoryBalances, investmentBalances] = await Promise.all([
    fetchWrapper({
      url: "account/balance",
      searchParams: { filterHidden: true },
    }),
    fetchWrapper({
      url: "category/balance",
      searchParams: { filterHidden: true },
    }),
    fetchWrapper({ url: "portfolio/balances" }),
  ]);

  return { accounts, categoryBalances, investmentBalances };
}
