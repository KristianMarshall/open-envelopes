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
  // The sidebar shows Portfolio only once there is an investment account
  let hasInvestments = false;
  // The newest published version (the top bar's update notice) and whether
  // the install checks for one (Settings > Display)
  let latestVersion = null;
  let updateCheck = true;
  if (!userError) {
    try {
      const assistant = await fetchWrapper({ url: "assistant" });
      assistantEnabled = assistant.enabled;
      mcpEnabled = assistant.mcp;
    } catch (error) {
      console.error(error);
    }
    try {
      const updates = await fetchWrapper({ url: "updates" });
      latestVersion = updates.latest;
      updateCheck = updates.enabled;
    } catch (error) {
      console.error(error);
    }
    try {
      const investments = await fetchWrapper({ url: "portfolio/accounts" });
      hasInvestments = investments.length > 0;
    } catch (error) {
      console.error(error);
    }
  }
  return { user, userError, assistantEnabled, mcpEnabled, hasInvestments, latestVersion, updateCheck };
}
