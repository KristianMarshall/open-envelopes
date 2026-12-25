import { beforeEach, describe, expect, test, vi } from "vitest";
import { DateTime } from "luxon";
import {
  changesOf,
  defineUndoResource,
  detailStep,
  getResource,
  registerUndoView,
} from "./undoResources";
import {
  clear,
  dropStale,
  getState,
  push,
  recentChanges,
  redo,
  undo,
  undoneChanges,
} from "./undoStack";

const row = (id, extra = {}) => ({ thingID: id, gridRowID: id, name: "a", ...extra });
const entry = (id, extra = {}) => ({ id, index: id, row: row(id), ...extra });
const edit = (...ids) => ({
  resource: "thing",
  kind: "edit",
  data: {
    entries: ids.map((id) => ({
      id,
      row: row(id, { name: "b" }),
      changes: { name: { from: "a", to: "b" } },
    })),
  },
});
const create = (...ids) => ({
  resource: "thing",
  kind: "create",
  data: { entries: ids.map((id) => entry(id)) },
});
const remove = (...ids) => ({ ...create(...ids), kind: "delete" });

let calls;
let fail;
beforeEach(() => {
  clear();
  calls = [];
  fail = null;
  const record = (name) =>
    vi.fn(async (arg) => {
      if (fail?.(name, arg)) throw fail(name, arg);
      calls.push([name, arg]);
    });
  defineUndoResource("thing", {
    idField: "thingID",
    ignoreFields: ["gridRowID"],
    save: record("save"),
    restore: record("restore"),
    remove: record("remove"),
    labels: { one: "thing", many: "things" },
  });
});

describe("changesOf", () => {
  test("keeps only the changed fields, ignoring non-data ones", () => {
    expect(changesOf("thing", row(1, { name: "b", gridRowID: 9 }), row(1))).toEqual({
      name: { from: "a", to: "b" },
    });
  });

  test("a Luxon date equals its ISO date string", () => {
    const saved = row(1, { date: DateTime.fromISO("2022-12-03") });
    expect(changesOf("thing", saved, row(1, { date: "2022-12-03" }))).toEqual({});
  });
});

describe("the stack", () => {
  test("undo then redo run the step and move it between the sides", async () => {
    push(edit(1));
    expect(getState()).toMatchObject({ canUndo: true, canRedo: false, undoLabel: "edit thing" });

    expect(await undo()).toEqual({ ok: true, label: "edit thing" });
    expect(calls).toEqual([["save", row(1, { name: "a" })]]);
    expect(getState()).toMatchObject({ canUndo: false, canRedo: true, redoLabel: "edit thing" });

    await redo();
    expect(calls[1]).toEqual(["save", row(1, { name: "b" })]);
    expect(getState().canUndo).toBe(true);
  });

  test("a new step empties the redo side; the history holds 50 steps", async () => {
    push(edit(1));
    await undo();
    push(edit(2));
    expect(getState().canRedo).toBe(false);

    clear();
    calls.length = 0;
    for (let id = 1; id <= 60; id++) push(edit(id));
    for (let count = 0; count < 50; count++) await undo();
    expect(getState().canUndo).toBe(false);
    expect(calls).toHaveLength(50);
  });

  test("labels count the rows", () => {
    push(remove(1, 2, 3));
    expect(getState().undoLabel).toBe("delete 3 things");
    push(create(1));
    expect(getState().undoLabel).toBe("add thing");
  });

  test("delete and create steps restore and remove rows", async () => {
    push(remove(1));
    await undo();
    expect(calls).toEqual([["restore", row(1)]]);
    await redo();
    expect(calls[1]).toEqual(["remove", row(1)]);

    clear();
    push(create(2));
    await undo();
    expect(calls[2]).toEqual(["remove", row(2)]);
  });

  test("a batch is applied row by row and put back when one fails", async () => {
    push(remove(1, 2, 3));
    fail = (name, arg) => name === "restore" && arg.thingID === 3 && new Error("down");
    expect(await undo()).toMatchObject({ ok: false, dropped: false, message: "down" });
    // 1 and 2 were restored, then removed again
    expect(calls).toEqual([
      ["restore", row(1)],
      ["restore", row(2)],
      ["remove", row(2)],
      ["remove", row(1)],
    ]);
  });

  test("removeMany deletes a batch in one request", async () => {
    const removeMany = vi.fn();
    defineUndoResource("thing", {
      idField: "thingID",
      ignoreFields: [],
      remove: vi.fn(),
      removeMany,
      labels: { one: "thing", many: "things" },
    });
    push(create(1, 2));
    await undo();
    expect(removeMany).toHaveBeenCalledWith([row(1), row(2)]);
  });

  test("restoreMany restores a batch in one request, and the grid follows in order", async () => {
    const restoreMany = vi.fn();
    const restore = vi.fn();
    defineUndoResource("thing", {
      idField: "thingID",
      ignoreFields: [],
      restore,
      restoreMany,
      remove: vi.fn(),
      labels: { one: "thing", many: "things" },
    });
    const inserted = [];
    const unregister = registerUndoView("thing", {
      insert: (shown, index) => inserted.push([shown.thingID, index]),
    });
    push(remove(1, 2));
    await undo();
    unregister();
    expect(restoreMany).toHaveBeenCalledWith([row(1), row(2)]);
    expect(restore).not.toHaveBeenCalled();
    expect(inserted).toEqual([
      [1, 1],
      [2, 2],
    ]);
  });

  test("a single row is restored by restore, even with restoreMany", async () => {
    const restoreMany = vi.fn();
    const restore = vi.fn();
    defineUndoResource("thing", {
      idField: "thingID",
      ignoreFields: [],
      restore,
      restoreMany,
      remove: vi.fn(),
      labels: { one: "thing", many: "things" },
    });
    push(remove(1));
    await undo();
    expect(restore).toHaveBeenCalledWith(row(1));
    expect(restoreMany).not.toHaveBeenCalled();
  });

  test("a failed step stays for a retry", async () => {
    push(edit(1));
    fail = () => new Error("offline");
    expect(await undo()).toMatchObject({ ok: false, dropped: false });
    expect(getState().canUndo).toBe(true);

    fail = null;
    expect(await undo()).toMatchObject({ ok: true });
    expect(getState().canUndo).toBe(false);
  });

  test("a step the server refuses is dropped", async () => {
    push(edit(1));
    fail = () => Object.assign(new Error("400: gone"), { status: 400 });
    expect(await undo()).toMatchObject({ ok: false, dropped: true });
    expect(getState()).toMatchObject({ canUndo: false, canRedo: false });
  });

  test("one step runs at a time", async () => {
    push(edit(1));
    push(edit(2));
    const first = undo();
    expect(getState().canUndo).toBe(false);
    expect(await undo()).toBeUndefined();
    await first;
    expect(calls).toHaveLength(1);
  });

  test("a grid view shows the result", async () => {
    const view = { getRow: () => undefined, update: vi.fn(), insert: vi.fn(), remove: vi.fn(), focus: vi.fn() };
    const unregister = registerUndoView("thing", view);
    push(edit(1));
    await undo();
    expect(view.update).toHaveBeenCalledWith(row(1, { name: "a" }));
    expect(view.focus).toHaveBeenCalledWith(1, "name");

    clear();
    push(remove(4));
    await undo();
    expect(view.insert).toHaveBeenCalledWith(row(4), 4);
    unregister();
  });
});

test("an edit starts from the open grid's current row", async () => {
  const unregister = registerUndoView("thing", {
    getRow: () => row(1, { name: "b", other: "changed outside the history" }),
    update: vi.fn(),
    focus: vi.fn(),
  });
  push(edit(1));
  await undo();
  expect(calls).toEqual([["save", row(1, { name: "a", other: "changed outside the history" })]]);
  unregister();
});

describe("a step kind of a resource", () => {
  test("describe gives the whole label, and runs like any other kind", async () => {
    const undoCall = vi.fn(async () => {});
    defineUndoResource("pay", {
      idField: "payID",
      ignoreFields: [],
      save: vi.fn(),
      restore: vi.fn(),
      remove: vi.fn(),
      labels: { one: "pay", many: "pays" },
      kinds: {
        change: {
          verb: "change",
          describe: ({ entries }) => `change pay and ${entries.length} others`,
          undo: undoCall,
          redo: vi.fn(async () => {}),
          touches: () => [],
        },
      },
    });
    push({ resource: "pay", kind: "change", data: { entries: [1, 2] } });
    expect(getState().undoLabel).toBe("change pay and 2 others");
    expect(await undo()).toEqual({ ok: true, label: "change pay and 2 others" });
    expect(undoCall).toHaveBeenCalledOnce();
  });
});

describe("other tabs' changes", () => {
  test("drop only the steps that touch the row", () => {
    push(edit(1));
    push(edit(2, 3));
    push(edit(4));
    dropStale({ table: "thing", data: { thingID: 3 } });
    expect(getState().undoLabel).toBe("edit thing");
    dropStale({ table: "other", data: { thingID: 4 } });
    expect(getState().canUndo).toBe(true);
  });

  test("the undo side and the redo side are both checked", async () => {
    push(edit(1));
    push(edit(2));
    await undo();
    dropStale({ table: "thing", data: { thingID: 2 } });
    expect(getState()).toMatchObject({ canUndo: true, canRedo: false });
    dropStale({ table: "thing", data: { thingID: 1 } });
    expect(getState().canUndo).toBe(false);
  });

  test("clear empties everything", () => {
    push(edit(1));
    clear();
    expect(getState()).toMatchObject({ canUndo: false, canRedo: false });
  });
});

describe("undoing one change by itself", () => {
  // "part" rows belong to a thing, by its thingID
  const part = (kind, id, thingID, changes) => ({
    resource: "part",
    kind,
    data: { entries: [{ id, index: 0, row: { partID: id, thingID }, changes }] },
  });
  const locks = () =>
    recentChanges().map(({ step, lockedBy }) => [step, lockedBy]);

  beforeEach(() => {
    const none = vi.fn(async () => {});
    defineUndoResource("thing", {
      idField: "thingID",
      ignoreFields: [],
      save: none,
      restore: none,
      remove: none,
      labels: { one: "thing", many: "things" },
      detail: (row, names) => names[row.thingID],
      usedAs: ["thingID"],
      baseFields: ["start"],
    });
    defineUndoResource("part", {
      idField: "partID",
      ignoreFields: [],
      save: none,
      restore: none,
      remove: none,
      labels: { one: "part", many: "parts" },
    });
  });

  test("an unrelated change is undone out of order, and redo brings it back", async () => {
    const [first, second] = [edit(1), edit(2)];
    push(first);
    push(second);
    expect(locks()).toEqual([
      [second, undefined],
      [first, undefined],
    ]);
    expect(await undo(first)).toMatchObject({ ok: true });
    expect(locks()).toEqual([[second, undefined]]);
    await redo();
    expect(recentChanges().map(({ step }) => step)).toEqual([first, second]);
  });

  test("a change of the same row locks the earlier one", async () => {
    const [first, second] = [edit(1), edit(1, 2)];
    push(first);
    push(second);
    expect(locks()[1]).toEqual([first, second]);
    expect(await undo(first)).toEqual({
      ok: false,
      label: "edit thing",
      message: "undo edit 2 things first",
    });
    await undo(second);
    expect(await undo(first)).toMatchObject({ ok: true });
  });

  test("undone changes are redone in any order, linked ones in the order they were done", async () => {
    const [first, second, other] = [edit(1), edit(1), edit(2)];
    [first, second, other].forEach(push);
    await undo(other);
    await undo(second);
    await undo(first);
    expect(undoneChanges().map(({ step, lockedBy }) => [step, lockedBy])).toEqual([
      [first, undefined],
      [second, first],
      [other, undefined],
    ]);
    expect(await redo(second)).toMatchObject({ ok: false, message: "redo edit thing first" });
    expect(await redo(other)).toMatchObject({ ok: true });
    expect(await redo(first)).toMatchObject({ ok: true });
    expect(await redo(second)).toMatchObject({ ok: true });
    expect(undoneChanges()).toEqual([]);
    expect(recentChanges()).toHaveLength(3);
  });

  test("adding a row is locked by a later change that uses it, a rename isn't", () => {
    const [add, rename] = [create(1), edit(2)];
    const [use, useRenamed] = [part("create", 7, 1), part("create", 8, 2)];
    [add, rename, use, useRenamed].forEach(push);
    expect(locks()).toEqual([
      [useRenamed, undefined],
      [use, undefined],
      [rename, undefined],
      [add, use],
    ]);
  });

  test("a change that used a row since deleted waits for the delete", () => {
    const move = part("edit", 7, 2, { thingID: { from: 1, to: 2 } });
    const removal = remove(1);
    push(move);
    push(removal);
    expect(locks()[1]).toEqual([move, removal]);
  });

  test("a base field is locked by every later use of the row", () => {
    const start = edit(1);
    start.data.entries[0].changes = { start: { from: 0, to: 100 } };
    const use = part("create", 7, 1);
    push(start);
    push(use);
    expect(locks()[1]).toEqual([start, use]);
  });

  test("a chosen step that the server refuses stays, unless it is the latest", async () => {
    const refuse = async () => {
      throw Object.assign(new Error("400: no"), { status: 400 });
    };
    defineUndoResource("thing", { ...getResource("thing"), save: refuse });
    const [first, second] = [edit(1), edit(2)];
    push(first);
    push(second);
    expect(await undo(first)).toMatchObject({ ok: false, dropped: false });
    expect(recentChanges()).toHaveLength(2);
    expect(await undo(second)).toMatchObject({ ok: false, dropped: true });
    expect(recentChanges()).toHaveLength(1);
  });

  test("a step that is gone from the history says so", async () => {
    expect(await undo(edit(1))).toMatchObject({ ok: false, label: "edit thing" });
  });

  test("the detail names the first row and counts the others", () => {
    expect(detailStep(create(1), { 1: "Rent" })).toBe("Rent");
    expect(detailStep(create(1, 2, 3), { 1: "Rent" })).toBe("Rent and 2 more");
    expect(detailStep(part("create", 7, 1), {})).toBe("");
  });
});
