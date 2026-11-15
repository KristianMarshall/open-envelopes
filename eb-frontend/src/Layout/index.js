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
  // and whether the MCP server is (Settings has a Connected apps tab then)
  let assistantEnabled = false;
  let mcpEnabled = false;
  if (!userError) {
    try {
      const assistant = await fetchWrapper({ url: "assistant" });
      assistantEnabled = assistant.enabled;
      mcpEnabled = assistant.mcp;
    } catch (error) {
      console.error(error);
    }
  }
  return { user, userError, assistantEnabled, mcpEnabled };
}
