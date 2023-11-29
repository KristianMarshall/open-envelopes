import { fetchWrapper } from "../../utils/api";

export async function loader() {
  const [catTransfer, categories] = await Promise.all([
    fetchWrapper({ url: "envelope-transfer" }),
    fetchWrapper({ url: "category" }),
  ]);
  //remove "Transfer" category from categories
  categories.splice(1, 1);
  return { catTransfer, categories };
}

export { default } from "./CatTransfer";
