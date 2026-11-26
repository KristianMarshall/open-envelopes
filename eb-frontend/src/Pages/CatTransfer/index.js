import { fetchWrapper } from "../../utils/api";
import { DateTime } from "luxon";
import { buildMap } from "../../utils/common";

const ACCOUNT_TRANSFER = 2;

// The grid's rows, on their own route (see Routes/index.jsx): fetched when the
// page is opened and not on revalidation, since the grid then keeps them
// current itself (saves, undo, SSE events, Got Paid)
export function rowsLoader() {
  return fetchWrapper({ url: "envelope-transfer" });
}

// The lookups and Got Paid's total, which the page reads with useLoaderData()
export async function loader() {
  const [allCategories, catGroups, pendingAutoTransfer] =
    await Promise.all([
      fetchWrapper({ url: "category" }),
      fetchWrapper({ url: "category/group" }),
      fetchWrapper({
        url: "envelope-transfer/autoTransfer",
        searchParams: { date: DateTime.now().toISODate() },
      }),
    ]);

  // Leave out Account Transfer, by its ID: the list is sorted by group, so
  // its position isn't fixed
  const categories = allCategories.filter(
    (category) => category.categoryID !== ACCOUNT_TRANSFER,
  );

  const categoryMap = buildMap(categories, "categoryID");
  const categoryGroupMap = buildMap(catGroups, "catGroupID");

  const autoTransferTotal = pendingAutoTransfer.reduce(
    (total, transfer) => total + transfer.catTranAmt,
    0
  );

  return {
    categories,
    categoryMap,
    categoryGroupMap,
    autoTransferTotal,
  };
}

export { default } from "./CatTransfer";
