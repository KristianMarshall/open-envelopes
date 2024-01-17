import { fetchWrapper } from "../../utils/api";

export { default } from "./RightSidebarLayout";

export async function loader() {
  const [accounts, [, categoryBalances]] = await Promise.all([
    fetchWrapper({ url: "account/balance" }),
    fetchWrapper({ url: "dashboard" }),
  ]);

  return { accounts, categoryBalances };
}
