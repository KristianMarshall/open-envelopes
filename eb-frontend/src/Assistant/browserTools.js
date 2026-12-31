// Runs the assistant's browser tools (backend: tools/browser.js) in the chat
// panel: the model's call has no server side, so the panel does it and answers
// with the output, and `useChat` then continues the conversation.
//   open_page      navigates to a page of the app
//   set_grid_view  sets the open page's grid view (gridView.js, assistantGrids.js),
//                  and its chart where the page has one (Transactions)
//   show_chart     nothing to do here: the chat draws it from the call's input
//                  (ChartPartRenderer.jsx)
//   start_tour     starts a getting-started step's tour (Components/GettingStarted/tour.js)
//                  and answers at once; on a phone it closes the chat first
//   read_screen    the page the user is on and its grid's view and rows on
//                  screen (screenView.js)
//   list_suggested_transactions  what the Transactions page suggests, whatever
//                  page is open (suggestedTransactions.js)
// ask_question isn't here: the user answers it, on its card
// (QuestionPartRenderer.jsx).
// A thrown Error is the tool's error result: the model sees its message.
import {
  gridAggregationModelSelector,
  gridFilteredSortedRowEntriesSelector,
  gridFilterModelSelector,
  gridListViewSelector,
  gridPaginatedVisibleSortedGridRowEntriesSelector,
  gridRowGroupingSanitizedModelSelector,
  gridSortModelSelector,
  gridVisibleColumnDefinitionsSelector,
} from "#mui-x/dataGrid";
import { DateTime } from "luxon";
import { routes } from "../Routes/routes";
import { applyGridResponse, openGrid, waitForGrid } from "./assistantGrids";
import { describeColumns, pageFiltersOf, toPromptResponse } from "./gridView";
import { describeScreen } from "./screenView";
import { describeSuggestions } from "./suggestedTransactions";

const absolute = (path) => (path.startsWith("/") ? path : `/${path}`);

// The names open_page takes, with the paths of the router's routes
export const PAGE_PATHS = {
  dashboard: absolute(routes.Dashboard),
  transactions: absolute(routes.Transactions),
  calendar: absolute(routes.bills),
  envelope_transfer: absolute(routes.catTran),
  net_worth: absolute(routes.NetWorth),
  portfolio: absolute(routes.portfolio),
  portfolio_activity: `${absolute(routes.portfolio)}?tab=activity`,
  spending: absolute(routes.spending),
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

const BROWSER_TOOLS = [
  "open_page",
  "set_grid_view",
  "show_chart",
  "start_tour",
  "read_screen",
  "list_suggested_transactions",
];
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
  const pageFilters = pageFiltersOf(gridFilterModelSelector(apiRef), input);
  const columns = apiRef.current.getAllColumns();
  await applyGridResponse(apiRef, toPromptResponse(input, columns));
  if (pageFilters.length) apiRef.current.upsertFilterItems(pageFilters);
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

// A cell as the grid shows it; a formatter that can't handle a group row's
// empty value shows nothing
const formattedCell = (apiRef, row, column) => {
  try {
    return apiRef.current.getRowFormattedValue(row, column);
  } catch {
    return undefined;
  }
};

// A group row's name, formatted by the column it groups (an envelope's name, not its ID)
const groupLabel = (apiRef, row, node) => {
  const column = apiRef.current.getColumn(node.groupingField);
  try {
    return column?.valueFormatter
      ? column.valueFormatter(node.groupingKey, row, column, apiRef)
      : node.groupingKey;
  } catch {
    return node.groupingKey;
  }
};

const readScreen = (page) => {
  const open = openGrid();
  if (!open) return describeScreen(page, null);
  const { name, apiRef } = open;
  const columns = gridVisibleColumnDefinitionsSelector(apiRef);
  // Rows held at the top (Transactions: just added, pending) come before the
  // page's; a suggested one isn't a transaction yet
  const pinned = apiRef.current.state.rows.additionalRowGroups?.pinnedRows?.top ?? [];
  const top = pinned.filter(({ id }) => !apiRef.current.getRow(id)?.suggestion);
  const paged = gridPaginatedVisibleSortedGridRowEntriesSelector(apiRef);
  const rows = [...top, ...paged].map(({ id }) => {
    const row = apiRef.current.getRow(id);
    const node = apiRef.current.getRowNode(id);
    return {
      ...(node?.type === "group" && {
        group: {
          label: groupLabel(apiRef, row, node),
          depth: node.depth,
          size: node.children.length,
        },
      }),
      values: Object.fromEntries(
        columns.map((column) => [column.field, formattedCell(apiRef, row, column)]),
      ),
    };
  });
  return describeScreen(page, {
    name,
    listView: gridListViewSelector(apiRef),
    filterModel: gridFilterModelSelector(apiRef),
    sortModel: gridSortModelSelector(apiRef),
    rowGrouping: gridRowGroupingSanitizedModelSelector(apiRef),
    aggregation: gridAggregationModelSelector(apiRef),
    matchingRows:
      top.length +
      gridFilteredSortedRowEntriesSelector(apiRef).filter(
        ({ id }) => apiRef.current.getRowNode(id)?.type === "leaf",
      ).length,
    columns,
    rows,
  });
};

// From fresh data, since any page may be open
const listSuggestedTransactions = async () => {
  // Imported here: the API's address needs a browser, which the unit tests lack
  const { loader, rowsLoader } = await import("../Pages/Transactions/loaders");
  const [lookups, transactions] = await Promise.all([loader(), rowsLoader()]);
  return describeSuggestions(transactions, lookups, DateTime.now());
};

/**
 * @param {string} toolName
 * @param {object} input - the call's arguments
 * @param {{ navigate: Function, currentPage: Function, closeChat: Function,
 *   updates?: object, revalidate?: Function, gridWaitMs?: number }} env -
 *   React Router's navigate; the page the user is on (pageContext.js); closes
 *   the chat when it covers the page; the main loader's updates (the updates
 *   tour needs them); reads the loaders again (once the invite tour's finish
 *   is saved); how long set_grid_view waits for a page's grid to open
 * @returns {Promise<object>} the tool's output
 */
export const runBrowserTool = async (
  toolName,
  input,
  { navigate, currentPage, closeChat, updates, revalidate, gridWaitMs },
) => {
  switch (toolName) {
    case "open_page":
      await navigate(pagePath(input.page));
      return { opened: input.page };
    case "set_grid_view":
      return setGridView(input, gridWaitMs);
    case "show_chart":
      return { shown: true };
    case "start_tour":
      // The tour needs the page, which the full-screen chat hides
      closeChat();
      // Imported here: tour.js needs a browser, which the unit tests lack
      (await import("../Components/GettingStarted/tour")).startStepTour(input.tour, {
        assistantEnabled: true,
        updates,
        onSaved: revalidate,
      });
      return { started: input.tour, note: "The tour is on the user's screen now." };
    case "read_screen":
      return readScreen(currentPage());
    case "list_suggested_transactions":
      return listSuggestedTransactions();
    default:
      throw new Error(`Unknown tool ${toolName}.`);
  }
};
