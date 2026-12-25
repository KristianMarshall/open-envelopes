import { fetchWrapper } from "../../utils/api";
import { buildMap } from "../../utils/common";

// The grid's rows, on their own route (see Routes/index.jsx): fetched when the
// page is opened and not on revalidation, since the grid then keeps them
// current itself (saves, undo, SSE events)
export function rowsLoader() {
  return fetchWrapper({ url: "transaction" });
}

// What the page and its edit cells read with useLoaderData(): the lookups, and
// what suggestions.js goes by
export async function loader() {
  const [lookups, timeOptions, suggestionSettings] = await Promise.all([
    lookupsLoader(),
    fetchWrapper({ url: "settings/timeOptions" }),
    fetchWrapper({ url: "suggestion" }),
  ]);
  return { ...lookups, timeOptions, suggestionSettings };
}

// The lookups the add and edit dialog needs, on the Dashboard too
export async function lookupsLoader() {
  const [accounts, categories, vendors, categoryGroups] =
    await Promise.all([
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
