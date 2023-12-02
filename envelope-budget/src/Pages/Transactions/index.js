import { fetchWrapper } from "../../utils/api";

export async function loader() {
  const [transactions, accounts, categories, vendors, categoryGroups] =
    await Promise.all([
      fetchWrapper({ url: "transaction" }),
      fetchWrapper({ url: "account" }),
      fetchWrapper({ url: "category" }),
      fetchWrapper({ url: "vendor" }),
      fetchWrapper({ url: "category/group" }),
    ]);

  const categoryMap = {};
  categories.forEach((category) => {
    categoryMap[category.categoryID] = category;
  });

  const categoryGroupMap = {};
  categoryGroups.forEach((catGroup) => {
    categoryGroupMap[catGroup.catGroupID] = catGroup;
  });
  return {
    transactions,
    accounts,
    categories,
    categoryMap,
    vendors,
    categoryGroups,
    categoryGroupMap,
  };
}

export { default } from "./Transactions";
