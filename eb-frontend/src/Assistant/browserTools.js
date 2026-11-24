// Runs the assistant's browser tools (backend: tools/browser.js) in the chat
// panel: the model's call has no server side, so the panel does it and answers
// with the output, and `useChat` then continues the conversation.
//   open_page      navigates to a page of the app
//   set_grid_view  sets the open page's grid view (gridView.js, assistantGrids.js),
//                  and its chart where the page has one (Transactions)
//   show_chart     nothing to do here: the chat draws it from the call's input
//                  (ChartPartRenderer.jsx)
// A thrown Error is the tool's error result: the model sees its message.
import { gridFilterModelSelector, gridListViewSelector } from "#mui-x/dataGrid";
import { routes } from "../Routes/routes";
import { applyGridResponse, waitForGrid } from "./assistantGrids";
import { describeColumns, pageFilterOf, toPromptResponse } from "./gridView";

const absolute = (path) => (path.startsWith("/") ? path : `/${path}`);

// The names open_page takes, with the paths of the router's routes
export const PAGE_PATHS = {
  dashboard: absolute(routes.Dashboard),
  transactions: absolute(routes.Transactions),
  envelope_transfer: absolute(routes.catTran),
  net_worth: absolute(routes.NetWorth),
  portfolio: absolute(routes.portfolio),
  portfolio_activity: `${absolute(routes.portfolio)}?tab=activity`,
  account_reports: absolute(routes.accountReports),
  settings: absolute(routes.settings),
};

// The page each grid lives on, for the message when it isn't open
const GRID_PAGES = {
  transactions: "transactions",
  envelope_transfers: "envelope_transfer",
  net_worth_entries: "net_worth",
  portfolio_activity: "portfolio_activity",
};

// A page's path; moving within the Portfolio keeps the account it shows
const pagePath = (page) => {
  const path = PAGE_PATHS[page];
  const here = globalThis.location;
  if (
    !path.startsWith(PAGE_PATHS.portfolio) ||
    here?.pathname !== PAGE_PATHS.portfolio
  )
    return path;
  const account = new URLSearchParams(here.search).get("account");
  if (!account) return path;
  const url = new URL(path, here.origin);
  url.searchParams.set("account", account);
  return url.pathname + url.search;
};

const BROWSER_TOOLS = ["open_page", "set_grid_view", "show_chart"];
export const isBrowserTool = (toolName) => BROWSER_TOOLS.includes(toolName);

// The grid's chart, once its page has registered it (a moment after the grid)
const waitForChartId = async (apiRef, timeoutMs = 2000) => {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const chartId = apiRef.current.state.chartsIntegration.activeChartId;
    if (chartId) return chartId;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("The table's chart didn't open. Try again, or use show_chart.");
};

const setGridView = async (input, gridWaitMs) => {
  const apiRef = await waitForGrid(input.grid, gridWaitMs);
  if (!apiRef)
    throw new Error(
      `The ${input.grid} table isn't open. Call open_page with "${GRID_PAGES[input.grid]}" first.`,
    );
  // A page turns the grid's charts on (Transactions); list view has no room
  const hasCharts = typeof apiRef.current.setChartType === "function";
  if (input.chart && !hasCharts)
    throw new Error(
      `The ${input.grid} table can't show a chart; only transactions can. Draw it in the chat with show_chart instead, with numbers you looked up.`,
    );
  if (input.chart && gridListViewSelector(apiRef))
    throw new Error(
      "The user's screen is too narrow for a chart above the table (a phone). Draw it in the chat with show_chart instead, with numbers you looked up (spending_summary).",
    );
  const chartId = input.chart
    ? await waitForChartId(apiRef)
    : hasCharts && apiRef.current.state.chartsIntegration.activeChartId;
  const pageFilter = pageFilterOf(gridFilterModelSelector(apiRef), input);
  const columns = apiRef.current.getAllColumns();
  await applyGridResponse(apiRef, toPromptResponse(input, columns));
  if (pageFilter) apiRef.current.upsertFilterItem(pageFilter);
  if (chartId) {
    // The grid has the categories and series now; the type draws the chart.
    // A call without a chart clears the one shown (the call is the whole view).
    if (!input.chart) {
      apiRef.current.updateChartDimensionsData(chartId, []);
      apiRef.current.updateChartValuesData(chartId, []);
    }
    apiRef.current.setChartType(chartId, input.chart?.type ?? "");
  }
  return {
    grid: input.grid,
    applied: true,
    totalRows: apiRef.current.getRowsCount(),
    columns: describeColumns(columns),
  };
};

/**
 * @param {string} toolName
 * @param {object} input - the call's arguments
 * @param {{ navigate: Function, gridWaitMs?: number }} env - React Router's
 *   navigate; how long set_grid_view waits for a page's grid to open
 * @returns {Promise<object>} the tool's output
 */
export const runBrowserTool = async (toolName, input, { navigate, gridWaitMs }) => {
  switch (toolName) {
    case "open_page":
      await navigate(pagePath(input.page));
      return { opened: input.page };
    case "set_grid_view":
      return setGridView(input, gridWaitMs);
    case "show_chart":
      return { shown: true };
    default:
      throw new Error(`Unknown tool ${toolName}.`);
  }
};
