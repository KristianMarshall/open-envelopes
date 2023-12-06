import { fetchWrapper } from "../../utils/api";

export { default } from "./Testing";

export async function loader() {
  const testing = await fetchWrapper({ url: "accountBalance" });
  return { testing };
}
