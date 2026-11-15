import { expect, test, vi } from "vitest";
import { isBrowserTool, PAGE_PATHS, runBrowserTool } from "./browserTools";

test("every page name has an absolute path of the app's routes", () => {
  expect(PAGE_PATHS).toEqual({
    dashboard: "/",
    transactions: "/transactions",
    envelope_transfer: "/envelope-transfer",
    net_worth: "/networth",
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

test("set_grid_view says so when the table isn't open", async () => {
  await expect(
    runBrowserTool(
      "set_grid_view",
      { grid: "transactions" },
      { navigate: vi.fn(), gridWaitMs: 50 },
    ),
  ).rejects.toThrow(/Call open_page with "transactions" first/);
});
