import { expect, test } from "vitest";
import { visitedPage } from "./visitedPage";

test("a page goes by its name", () => {
  expect(visitedPage("/")).toBe("Dashboard");
  expect(visitedPage("/reports/account")).toBe("Account Reports");
  expect(visitedPage("/settings/users")).toBe("Settings > Users and passkeys");
});

test("any other address isn't a page", () => {
  for (const pathname of ["/settings", "/settings/rent", "/connect/abc123", "/rent-1200"])
    expect(visitedPage(pathname)).toBeUndefined();
});
