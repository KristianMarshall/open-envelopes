import { fetchWrapper } from "../utils/api";

export { default as MainLayout } from "./MainLayout";

export async function loader() {
  let user, userError;
  try {
    user = await fetchWrapper({ url: "user" });
  } catch (error) {
    userError = error;
  }
  return { user, userError };
}
