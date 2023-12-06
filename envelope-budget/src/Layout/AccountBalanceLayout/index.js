import { fetchWrapper } from "../../utils/api";

export { default } from "./AccountBalanceLayout";

export async function loader() {
  const accounts = await fetchWrapper({ url: "accountBalance" });
  return { accounts };
}
