import { fetchWrapper } from "../../utils/api";
import { buildMap } from "../../utils/common";

export async function loader() {
  const [transactions, accounts, categories, vendors, categoryGroups] =
    await Promise.all([
      fetchWrapper({ url: "transaction" }),
      fetchWrapper({ url: "account" }),
      fetchWrapper({ url: "category" }),
      fetchWrapper({ url: "vendor" }),
      fetchWrapper({ url: "category/group" }),
    ]);

  const categoryMap = buildMap(categories, "categoryID");
  const categoryGroupMap = buildMap(categoryGroups, "catGroupID");
  const accountMap = buildMap(accounts, "accountID");
  const vendorMap = buildMap(vendors, "vendorID");

  return {
    transactions,
    accounts,
    accountMap,
    categories,
    categoryMap,
    vendors,
    vendorMap,
    categoryGroups,
    categoryGroupMap,
  };
}

export { default } from "./Transactions";
