// The starter sets' undo steps: the data a starter set becomes, and the
// `starter` kind of the category resource running against a recorded API.
import { beforeEach, describe, expect, test, vi } from "vitest";

const calls = [];
let failOn = null;
vi.mock("../../utils/api", () => ({
  fetchWrapper: vi.fn(async ({ method, url, body }) => {
    if (failOn?.(method, url, body)) throw new Error(`${method} ${url} failed`);
    calls.push(`${method} ${url} ${body?.id ?? body?.categoryID ?? body?.catGroupID ?? ""}`.trim());
    return {};
  }),
}));

const { starterAccountEntries, starterEnvelopeData } = await import("./starterSets");
const { describeStep, runStep, touchedRows } = await import("../../Undo/undoResources");
await import("../../Undo/resources/category");
await import("../../Undo/resources/categoryGroup");

const saved = {
  groups: [
    { catGroupID: 7, catGroupName: "Housing" },
    { catGroupID: 8, catGroupName: "Irregular" },
  ],
  envelopes: [
    { categoryID: 20, categoryName: "🏠 Rent or Mortgage", catGroupID: 7 },
    { categoryID: 21, categoryName: "💡 Utilities", catGroupID: 7 },
    { categoryID: 22, categoryName: "🎁 Gifts", catGroupID: 8 },
  ],
};
const step = () => ({ resource: "category", kind: "starter", data: starterEnvelopeData(saved) });

beforeEach(() => {
  calls.length = 0;
  failOn = null;
});

describe("starterEnvelopeData", () => {
  test("groups become Budget Config's heading rows; rows carry their grid IDs", () => {
    const { groups, entries } = starterEnvelopeData(saved);
    expect(groups[0]).toMatchObject({
      id: "group-7",
      row: { catGroupID: 7, categoryName: "Housing", header: true, gridRowID: "group-7" },
    });
    expect(entries[2]).toMatchObject({ id: 22, row: { categoryID: 22, gridRowID: 22 } });
  });
});

describe("starterAccountEntries", () => {
  test("are Settings > Accounts' rows, first in its grid", () => {
    const entries = starterAccountEntries([
      { accountID: 5, accountName: "💳 Spending", accountHidden: 0 },
      { accountID: 6, accountName: "💰 Savings", accountHidden: 0 },
    ]);
    expect(entries.map((entry) => [entry.id, entry.index])).toEqual([
      ["account-5", 0],
      ["account-6", 1],
    ]);
    expect(entries[0].row).toMatchObject({ accountHidden: false, investment: false });
  });
});

describe("the starter step", () => {
  test("is one step named for the set, touching every envelope and group", () => {
    expect(describeStep(step())).toBe("add starter envelopes");
    expect(touchedRows(step())).toEqual([
      { table: "category", id: 20 },
      { table: "category", id: 21 },
      { table: "category", id: 22 },
      { table: "catGroup", id: 7 },
      { table: "catGroup", id: 8 },
    ]);
  });

  test("undo deletes the envelopes, then the groups", async () => {
    await runStep(step(), "undo");
    expect(calls).toEqual([
      "DELETE category 20",
      "DELETE category 21",
      "DELETE category 22",
      "DELETE category/group 7",
      "DELETE category/group 8",
    ]);
  });

  test("redo brings each group back before its envelopes", async () => {
    await runStep(step(), "redo");
    expect(calls).toEqual([
      "POST category/group 7",
      "POST category 20",
      "POST category 21",
      "POST category/group 8",
      "POST category 22",
    ]);
  });

  test("a redo that fails part-way takes back what it restored", async () => {
    failOn = (method, url, body) => method === "POST" && body.catGroupID === 8 && url === "category/group";
    await expect(runStep(step(), "redo")).rejects.toThrow("failed");
    expect(calls).toEqual([
      "POST category/group 7",
      "POST category 20",
      "POST category 21",
      "DELETE category 21",
      "DELETE category 20",
      "DELETE category/group 7",
    ]);
  });

  test("an undo whose group delete fails puts the envelopes back", async () => {
    failOn = (method, url) => method === "DELETE" && url === "category/group";
    await expect(runStep(step(), "undo")).rejects.toThrow("failed");
    expect(calls.slice(3)).toEqual(["POST category 20", "POST category 21", "POST category 22"]);
  });
});
