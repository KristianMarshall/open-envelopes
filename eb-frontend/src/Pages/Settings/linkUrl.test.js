import { expect, test } from "vitest";
import { linkUrl } from "./linkUrl";

test("the token is the link's fragment", () => {
  const url = new URL(linkUrl("abc_DEF-123", "https://budget.example.com"));
  expect(url.pathname).toBe("/link");
  expect(url.hash).toBe("#abc_DEF-123");
  expect(url.search).toBe("");
});
