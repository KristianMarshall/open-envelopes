// The public demo (docs/ops/public-demo.md) is always in the sample budget;
// any other build only while this tab's sessionStorage says so.
import { afterEach, expect, test, vi } from "vitest";

async function load({ demo = "", stored = {}, pathname = "/" } = {}) {
  vi.resetModules();
  vi.stubEnv("VITE_DEMO", demo);
  vi.stubGlobal("location", { pathname });
  vi.stubGlobal("sessionStorage", {
    getItem: (key) => stored[key] ?? null,
    removeItem: (key) => delete stored[key],
  });
  return import("./sampleMode");
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test("the demo shows the sample with nothing stored, on every page", async () => {
  for (const pathname of ["/", "/login"]) {
    const { isDemo, isSampleBudget } = await load({ demo: "1", pathname });
    expect([isDemo, isSampleBudget]).toEqual([true, true]);
  }
});

test("the demo's refusal doesn't point at Leave, which it hasn't got", async () => {
  expect((await load({ demo: "1" })).sampleRefusal().message).not.toContain("Leave");
  expect((await load()).sampleRefusal().message).toContain("Leave it");
});

test("the app shows the sample only while it was entered, and never on the sign-in pages", async () => {
  expect((await load()).isSampleBudget).toBe(false);
  expect((await load({ stored: { sampleBudget: "1" } })).isSampleBudget).toBe(true);
  expect((await load({ stored: { sampleBudget: "1" }, pathname: "/login" })).isSampleBudget).toBe(false);
});
