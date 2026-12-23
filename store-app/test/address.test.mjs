import test from "node:test";
import assert from "node:assert/strict";
import { budgetOrigin, codeFrom, isBudgetPage, safeFileName, toBase64Url } from "../src/address.js";

test("an address is taken with or without https and a path", () => {
  for (const typed of ["budget.tail1.ts.net", " https://Budget.tail1.ts.net/settings?x=1 ", "HTTPS://budget.tail1.ts.net"])
    assert.equal(budgetOrigin(typed), "https://budget.tail1.ts.net");
  assert.equal(budgetOrigin("example.com:8443"), "https://example.com:8443");
});

test("anything else is refused", () => {
  for (const typed of ["", "budget", "http://example.com", "javascript://example.com", "a@example.com", "not a host.com"])
    assert.equal(budgetOrigin(typed), null, typed);
});

test("only the budget's own pages are its pages", () => {
  assert.ok(isBudgetPage("https://a.example.com", "https://a.example.com"));
  assert.ok(isBudgetPage("https://a.example.com/settings", "https://a.example.com"));
  assert.ok(!isBudgetPage("https://a.example.com.evil.com/", "https://a.example.com"));
  assert.ok(!isBudgetPage("https://b.example.com/", "https://a.example.com"));
});

test("the code comes out of the link back", () => {
  const code = "a".repeat(43);
  assert.equal(codeFrom(`openenvelopes://signed-in?code=${code}`), code);
  assert.equal(codeFrom("openenvelopes://signed-in?code=short"), null);
});

test("base64 becomes base64url", () => assert.equal(toBase64Url("a+b/c=="), "a-b_c"));

test("a file name can't leave its folder", () => {
  assert.equal(safeFileName("Budget 2026-12.csv"), "Budget 2026-12.csv");
  assert.equal(safeFileName("../../x.csv"), "_.._x.csv");
  assert.equal(safeFileName(""), "file");
});
