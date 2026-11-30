import { expect, test } from "vitest";
import {
  conversationTotals,
  countSearches,
  SEARCH_PRICE,
  formatCost,
  formatTokens,
  usageCost,
} from "./usage";

const prices = { input: 2, output: 10, cached: 0.1 };

test("token counts are abbreviated from a thousand", () => {
  expect(formatTokens({ input: 1234, output: 321 })).toBe("1.2K in · 321 out");
  expect(formatTokens({ input: 45_678, output: 999 })).toBe("45.7K in · 999 out");
  expect(formatTokens({ input: 3_450_000, output: 12_000 })).toBe("3.5M in · 12K out");
});

test("cost is tokens times the price per million, cached tokens at the cached price", () => {
  // 1M input (400k of them cached) and 100k output:
  // 600k * 2 + 400k * 0.1 + 100k * 10 = 1.2 + 0.04 + 1 = 2.24
  expect(
    usageCost({ input: 1_000_000, output: 100_000, cachedInput: 400_000 }, prices),
  ).toBeCloseTo(2.24);
  expect(usageCost({ input: 500, output: 500 }, prices)).toBeCloseTo(0.006);
});

test("a missing cached price falls back to the input price, a missing other price means no estimate", () => {
  expect(
    usageCost({ input: 1_000_000, output: 0, cachedInput: 500_000 }, { input: 2, output: 10, cached: null }),
  ).toBeCloseTo(2);
  expect(usageCost({ input: 1, output: 1 }, { input: 2, output: null, cached: null })).toBeNull();
  expect(usageCost({ input: 1, output: 1 }, null)).toBeNull();
});

const reply = (modelID, input, output) => ({
  role: "assistant",
  metadata: { modelID, usage: { input, output, cachedInput: 0 } },
});
const models = [
  { id: "1", prices },
  { id: "2", prices: null },
];

test("a conversation adds its replies up, with each reply's own model's prices", () => {
  const totals = conversationTotals(
    [{ role: "user" }, reply("1", 1000, 100), reply("1", 2000, 200)],
    models,
  );
  expect(totals.input).toBe(3000);
  expect(totals.output).toBe(300);
  expect(totals.cost).toBeCloseTo(0.009);
});

test("one reply without prices leaves the conversation with tokens only; no usage means no totals", () => {
  expect(conversationTotals([reply("1", 10, 10), reply("2", 10, 10)], models).cost).toBeNull();
  expect(conversationTotals([reply("9", 10, 10)], models).cost).toBeNull();
  expect(conversationTotals([{ role: "user" }, { role: "assistant" }], models)).toBeNull();
});

test("a cost is rounded to cents, and tiny ones say so", () => {
  expect(formatCost(0.0312)).toBe("≈ $0.03");
  expect(formatCost(0.001)).toBe("< $0.01");
  expect(formatCost(12.345)).toBe("≈ $12.35");
});

const search = (state = "output-available") => ({ type: "tool-web_search", state });

test("web searches are counted in the usage line and cost a cent each", () => {
  expect(formatTokens({ input: 10, output: 5, searches: 1 })).toBe("10 in · 5 out · 1 search");
  expect(formatTokens({ input: 10, output: 5, searches: 3 })).toBe("10 in · 5 out · 3 searches");
  // One still running isn't counted yet
  expect(countSearches([search(), search(), search("input-available"), { type: "text" }])).toBe(2);
  const searched = { ...reply("1", 1000, 100), parts: [search(), search()] };
  const totals = conversationTotals([searched], models);
  expect(totals.searches).toBe(2);
  // 1000 * 2 / 1M + 100 * 10 / 1M = 0.003, plus 2 searches
  expect(totals.cost).toBeCloseTo(0.003 + 2 * SEARCH_PRICE);
});
