import { fetchWrapper } from "../../utils/api";

export async function loader() {
  const [transactions, accounts, categories, vendors] = await Promise.all([
    fetchWrapper({ url: "transaction" }),
    fetchWrapper({ url: "account" }),
    fetchWrapper({ url: "category" }),
    fetchWrapper({ url: "vendor" }),
  ]);
  return { transactions, accounts, categories, vendors };
}

export { default } from "./Transactions";
