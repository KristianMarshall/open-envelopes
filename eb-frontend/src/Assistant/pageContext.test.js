import { expect, test } from "vitest";
import { pageContext } from "./pageContext";

const beside = { chatCovers: false, pageListView: false };
const at = (pathname, search = "", screen = beside) =>
  pageContext({ pathname, search }, screen);

test("the page's name is open_page's, with the Portfolio's tab from the query", () => {
  expect(at("/")).toEqual({ name: "dashboard", path: "/", layout: "beside" });
  expect(at("/transactions").name).toBe("transactions");
  expect(at("/envelope-transfer").name).toBe("envelope_transfer");
  expect(at("/networth", "?endDate=2022-11").name).toBe("net_worth");
  expect(at("/portfolio", "?account=2").name).toBe("portfolio");
  expect(at("/portfolio", "?account=2&tab=activity")).toEqual({
    name: "portfolio_activity",
    path: "/portfolio?account=2&tab=activity",
    layout: "beside",
  });
  expect(at("/bills").name).toBe("calendar");
  expect(at("/reports/spending", "?group=3").name).toBe("spending");
  expect(at("/reports/account").name).toBe("account_reports");
  expect(at("/settings").name).toBe("settings");
  expect(at("/settings/accounts").name).toBe("settings");
  expect(at("/nowhere").name).toBe(null);
  expect(at("/transactionsx").name).toBe(null);
});

test("the layout: the chat covers the page, or sits beside it, cards or not", () => {
  expect(at("/", "", { chatCovers: true, pageListView: true }).layout).toBe("covers");
  expect(at("/", "", { chatCovers: false, pageListView: true }).layout).toBe("beside-cards");
  expect(at("/", "", beside).layout).toBe("beside");
});

test("a long address is cut to what the backend takes", () => {
  expect(at("/networth", `?hidden=${"x".repeat(600)}`).path).toHaveLength(500);
});
