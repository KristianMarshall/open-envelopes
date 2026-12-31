import { expect, test, vi } from "vitest";
import { isBrowserTool, PAGE_PATHS, runBrowserTool } from "./browserTools";

test("every page name has an absolute path of the app's routes", () => {
  expect(PAGE_PATHS).toEqual({
    dashboard: "/",
    transactions: "/transactions",
    calendar: "/bills",
    envelope_transfer: "/envelope-transfer",
    net_worth: "/networth",
    portfolio: "/portfolio",
    portfolio_activity: "/portfolio?tab=activity",
    spending: "/reports/spending",
    account_reports: "/reports/account",
    settings: "/settings",
  });
});

test("open_page navigates, and only the browser tools are ours to run", async () => {
  const navigate = vi.fn().mockResolvedValue(undefined);
  expect(
    await runBrowserTool("open_page", { page: "net_worth" }, { navigate }),
  ).toEqual({ opened: "net_worth" });
  expect(navigate).toHaveBeenCalledWith("/networth");
  expect(isBrowserTool("open_page")).toBe(true);
  expect(isBrowserTool("show_chart")).toBe(true);
  expect(isBrowserTool("list_accounts")).toBe(false);
});

test("open_page keeps the account shown when moving within the Portfolio", async () => {
  const navigate = vi.fn().mockResolvedValue(undefined);
  const open = (page) => runBrowserTool("open_page", { page }, { navigate });
  vi.stubGlobal("location", {
    origin: "http://app",
    pathname: "/portfolio",
    search: "?account=2",
  });
  await open("portfolio_activity");
  expect(navigate).toHaveBeenLastCalledWith("/portfolio?tab=activity&account=2");
  await open("portfolio");
  expect(navigate).toHaveBeenLastCalledWith("/portfolio?account=2");
  await open("net_worth");
  expect(navigate).toHaveBeenLastCalledWith("/networth");

  vi.stubGlobal("location", { origin: "http://app", pathname: "/", search: "?account=2" });
  await open("portfolio_activity");
  expect(navigate).toHaveBeenLastCalledWith("/portfolio?tab=activity");
  vi.unstubAllGlobals();
});

test("read_screen gives the page, and no table when no grid is open", async () => {
  const page = { name: "dashboard", path: "/", layout: "covers" };
  const output = await runBrowserTool("read_screen", {}, { navigate: vi.fn(), currentPage: () => page });
  expect(output).toEqual({ page, table: null, note: expect.any(String) });
  expect(isBrowserTool("read_screen")).toBe(true);
});

test("set_grid_view says so when the table isn't open", async () => {
  await expect(
    runBrowserTool(
      "set_grid_view",
      { grid: "transactions" },
      { navigate: vi.fn(), gridWaitMs: 50 },
    ),
  ).rejects.toThrow(/Call open_page with "transactions" first/);
});
