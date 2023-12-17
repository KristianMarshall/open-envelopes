import { fetchWrapper } from "../../utils/api";
import { buildMap } from "../../utils/common";

export async function loader() {
  const [catTransfer, categories, catGroups] = await Promise.all([
    fetchWrapper({ url: "envelope-transfer" }),
    fetchWrapper({ url: "category" }),
    fetchWrapper({ url: "category/group" }),
  ]);

  //remove "Transfer" category from categories
  categories.splice(1, 1);

  const categoryMap = buildMap(categories, "categoryID");
  const categoryGroupMap = buildMap(catGroups, "catGroupID");

  return { catTransfer, categories, categoryMap, categoryGroupMap };
}

export { default } from "./CatTransfer";
