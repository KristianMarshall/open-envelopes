import { fetchWrapper } from "../../utils/api";

export async function loader() {
  const [catTransfer, categories, catGroups] = await Promise.all([
    fetchWrapper({ url: "envelope-transfer" }),
    fetchWrapper({ url: "category" }),
    fetchWrapper({ url: "category/group" }),
  ]);

  //remove "Transfer" category from categories
  categories.splice(1, 1);

  const categoryMap = {};
  categories.forEach((category) => {
    categoryMap[category.categoryID] = category;
  });

  const categoryGroupMap = {};
  catGroups.forEach((group) => {
    categoryGroupMap[group.catGroupID] = group;
  });
  return { catTransfer, categories, categoryMap, categoryGroupMap };
}

export { default } from "./CatTransfer";
