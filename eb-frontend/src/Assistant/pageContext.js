// Which page the user is on and how the chat sits on screen, sent with every
// chat request (the transport's body in AssistantPanel.jsx) and returned by
// the read_screen tool: `{ name, path, layout }`. The backend checks it and
// tells the model (eb-backend/Assistant/pageContext.js).
//   name    open_page's name for the page (PAGE_PATHS), or null
//   path    the address: pathname and search
//   layout  "covers": the chat is the full-screen dialog (a phone);
//           "beside": the drawer beside the page;
//           "beside-cards": beside a page so narrow its grids are in list view
import { PAGE_PATHS } from "./browserTools";

// The backend refuses a longer one (a chart's hidden series can make it long)
const MAX_PATH = 500;

// The portfolio's Activity tab is a query; every other page is its path
const pageName = ({ pathname, search }) => {
  if (pathname === PAGE_PATHS.portfolio)
    return new URLSearchParams(search).get("tab") === "activity"
      ? "portfolio_activity"
      : "portfolio";
  const found = Object.entries(PAGE_PATHS).find(
    ([, path]) =>
      pathname === path || (path !== "/" && pathname.startsWith(`${path}/`)),
  );
  return found?.[0] ?? null;
};

/**
 * @param {{ pathname: string, search: string }} location - window.location
 * @param {{ chatCovers: boolean, pageListView: boolean }} screen - whether the
 *   chat is the full-screen dialog, and whether the page is narrow enough for
 *   list view (usePageMediaQuery)
 * @returns {{ name: string | null, path: string, layout: string }}
 */
export const pageContext = ({ pathname, search }, { chatCovers, pageListView }) => ({
  name: pageName({ pathname, search }),
  path: (pathname + search).slice(0, MAX_PATH),
  layout: chatCovers ? "covers" : pageListView ? "beside-cards" : "beside",
});
