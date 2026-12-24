import { expect, test } from "vitest";
import { appText, pageName, publicIssueUrl } from "./feedbackDetails";

test("a page goes by its name in the menu, or its path", () => {
  expect(pageName("/")).toBe("Dashboard");
  expect(pageName("/transactions")).toBe("Transactions");
  expect(pageName("/networth")).toBe("Net Worth");
  expect(pageName("/settings/users")).toBe("/settings/users");
});

test("the app's text has the version, the browser and the window's size", () => {
  const userAgent = "Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36";
  expect(appText("2.53.0", { navigator: { userAgent }, innerWidth: 480, innerHeight: 1120 })).toBe(
    "v2.53.0, Chrome on Android, 480 × 1120",
  );
});

test("a public issue starts with only the version", () => {
  const url = new URL(publicIssueUrl("2.53.0"));
  expect(url.pathname).toBe("/KristianMarshall/open-envelopes/issues/new");
  expect([...url.searchParams]).toEqual([["body", "\n\nOpen Envelopes v2.53.0"]]);
});
