// The starter envelopes' undo step: the data the set becomes, and the
// `starter` kind of the category resource running against a recorded API;
// and the envelopes tour's Start blank.
import { beforeEach, describe, expect, test, vi } from "vitest";

const calls = [];
let failOn = null;
// GET category's answer: the envelopes as saved now
let categoriesNow = [];
vi.mock("../../utils/api", () => ({
  fetchWrapper: vi.fn(async ({ method, url, body }) => {
    if (!method && url === "category") return categoriesNow;
    if (failOn?.(method, url, body)) throw new Error(`${method} ${url} failed`);
    calls.push(`${method} ${url} ${body?.id ?? body?.categoryID ?? body?.catGroupID ?? ""}`.trim());
    return {};
  }),
}));

const { removeUntouchedStarter, starterEnvelopeData } = await import("./starterSets");
const undoStack = await import("../../Undo/undoStack");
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

describe("Start blank", () => {
  const now = (changes = {}) =>
    saved.envelopes.map((envelope) => ({
      ...envelope,
      categoryBudget: 0,
      categoryDeleted: 0,
      ...changes[envelope.categoryID],
    }));

  test("takes out the untouched examples and the groups left empty, and Undo forgets the set", async () => {
    undoStack.clear();
    undoStack.push(step());
    // The user's own envelope in Housing, and Utilities given an amount
    categoriesNow = [
      ...now({ 21: { categoryBudget: 120 } }),
      { categoryID: 30, categoryName: "💰 Savings", catGroupID: 7, categoryBudget: 210, categoryDeleted: 0 },
    ];
    await removeUntouchedStarter(starterEnvelopeData(saved));
    expect(calls).toEqual(["DELETE category 20", "DELETE category 22", "DELETE category/group 8"]);
    expect(undoStack.getState().canUndo).toBe(false);
  });

  test("keeps a renamed example, and takes out every group once all are untouched", async () => {
    categoriesNow = now({ 22: { categoryName: "🎁 Birthdays" } });
    await removeUntouchedStarter(starterEnvelopeData(saved));
    expect(calls).toEqual(["DELETE category 20", "DELETE category 21", "DELETE category/group 7"]);
  });
});
