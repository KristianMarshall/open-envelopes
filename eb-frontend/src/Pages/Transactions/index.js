import { fetchWrapper } from "../../utils/api";
import { buildMap } from "../../utils/common";

// The grid's rows, on their own route (see Routes/index.jsx): fetched when the
// page is opened and not on revalidation, since the grid then keeps them
// current itself (saves, undo, SSE events)
export function rowsLoader() {
  return fetchWrapper({ url: "transaction" });
}

// The lookups the page and its edit cells read with useLoaderData()
export async function loader() {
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

export { default } from "./Transactions";
