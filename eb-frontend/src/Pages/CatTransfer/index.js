import { fetchWrapper } from "../../utils/api";
import { DateTime } from "luxon";
import { buildMap } from "../../utils/common";

export async function loader() {
  const [catTransfer, categories, catGroups, pendingAutoTransfer] =
    await Promise.all([
      fetchWrapper({ url: "envelope-transfer" }),
      fetchWrapper({ url: "category" }),
      fetchWrapper({ url: "category/group" }),
      fetchWrapper({
        url: "envelope-transfer/autoTransfer",
        searchParams: { date: DateTime.now().toISODate() },
      }),
    ]);

  //remove "Transfer" category from categories
  categories.splice(1, 1);

  const categoryMap = buildMap(categories, "categoryID");
  const categoryGroupMap = buildMap(catGroups, "catGroupID");

  const autoTransferTotal = pendingAutoTransfer.reduce(
    (total, transfer) => total + transfer.catTranAmt,
    0
  );

  return {
    catTransfer,
    categories,
    categoryMap,
    categoryGroupMap,
    autoTransferTotal,
  };
}

export { default } from "./CatTransfer";
