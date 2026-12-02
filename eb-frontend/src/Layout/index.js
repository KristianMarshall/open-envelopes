import { fetchWrapper } from "../utils/api";
import { isUnreachable } from "../utils/unreachable";

export { default as MainLayout } from "./MainLayout";

export async function loader() {
  let user, userError;
  try {
    user = await fetchWrapper({ url: "user" });
  } catch (error) {
    // The server is off or the device offline: the route's error page says
    // so (not the sign-in dialog, which a missing session opens)
    if (isUnreachable(error)) throw error;
    userError = error;
  }
  // Whether the budget assistant is switched on (a button shows only then)
  // and whether the MCP server is (Settings has a Connected apps tab then)
  let assistantEnabled = false;
  let mcpEnabled = false;
  // The sidebar shows Portfolio only once there is an investment account
  let hasInvestments = false;
  // GET /api/updates: the newest published version (the top bar's update
  // notice), the update check's and automatic updates' switches and the last
  // update and backup (Settings > Display)
  let updates = { enabled: true, latest: null, timeZone: null, autoUpdate: null, backup: null };
  // GET /api/setup-progress: the getting-started checklist's steps (the
  // button in the bottom-right corner); read again after every save and SSE burst, so they tick off
  let setupProgress = null;
  if (!userError) {
    try {
      setupProgress = await fetchWrapper({ url: "setup-progress" });
    } catch (error) {
      console.error(error);
    }
    try {
      const assistant = await fetchWrapper({ url: "assistant" });
      assistantEnabled = assistant.enabled;
      mcpEnabled = assistant.mcp;
    } catch (error) {
      console.error(error);
    }
    try {
      updates = await fetchWrapper({ url: "updates" });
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
  return { user, userError, assistantEnabled, mcpEnabled, hasInvestments, updates, setupProgress };
}
