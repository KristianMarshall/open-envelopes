import { fetchWrapper } from "../utils/api";

export { default as MainLayout } from "./MainLayout";

export async function loader() {
  let user, userError;
  try {
    user = await fetchWrapper({ url: "user" });
  } catch (error) {
    userError = error;
  }
  // Whether the budget assistant is switched on (a button shows only then)
  let assistantEnabled = false;
  if (!userError) {
    try {
      assistantEnabled = (await fetchWrapper({ url: "assistant" })).enabled;
    } catch (error) {
      console.error(error);
    }
  }
  return { user, userError, assistantEnabled };
}
