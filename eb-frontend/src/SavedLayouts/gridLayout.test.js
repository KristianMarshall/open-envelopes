import { describe, expect, test } from "vitest";
import {
  applyLayout,
  savedVisibility,
  withMovedColumn,
  withPinned,
  withVisibilityChange,
  withWidth,
} from "./gridLayout";

const columns = [
  { field: "date", width: 100 },
  { field: "memo", flex: 1 },
  { field: "amount", width: 80 },
  { field: "actions", width: 50, hideable: false },
];
const fields = columns.map((column) => column.field);
const fieldsOf = (result) => result.columns.map((column) => column.field);

describe("applyLayout", () => {
  test("nothing saved returns the same objects", () => {
    const initialState = { sorting: {} };
    const result = applyLayout(null, columns, initialState);
    expect(result.columns).toBe(columns);
    expect(result.initialState).toBe(initialState);
  });

  test("puts the columns in the saved order", () => {
    const order = ["amount", "date", "memo", "actions"];
    expect(fieldsOf(applyLayout({ order }, columns))).toEqual(order);
  });

  test("drops a saved column that no longer exists", () => {
    const order = ["gone", "amount", "date", "memo", "actions"];
    expect(fieldsOf(applyLayout({ order }, columns))).toEqual([
      "amount",
      "date",
      "memo",
      "actions",
    ]);
  });

  test("a new column goes after the column it follows by default", () => {
    // Saved before `memo` existed
    const order = ["amount", "date", "actions"];
    expect(fieldsOf(applyLayout({ order }, columns))).toEqual([
      "amount",
      "date",
      "memo",
      "actions",
    ]);
  });

  test("a new first column stays first", () => {
    const order = ["amount", "memo", "actions"];
    expect(fieldsOf(applyLayout({ order }, columns))[0]).toBe("date");
  });

  test("a repeated or malformed order does no harm", () => {
    expect(fieldsOf(applyLayout({ order: ["memo", "memo"] }, columns))).toEqual(
      ["date", "memo", "amount", "actions"],
    );
    expect(fieldsOf(applyLayout({ order: "memo" }, columns))).toEqual(fields);
  });

  test("a saved width replaces the default and ends a column's flex", () => {
    const result = applyLayout({ widths: { memo: 260, date: 120 } }, columns);
    expect(result.columns[1]).toMatchObject({ width: 260, flex: 0 });
    expect(result.columns[0]).toMatchObject({ width: 120 });
    expect(result.columns[2]).toBe(columns[2]);
  });

  test("ignores a width that isn't a positive number", () => {
    const widths = { date: "wide", amount: -5 };
    const result = applyLayout({ widths }, columns);
    expect(result.columns[0]).toBe(columns[0]);
    expect(result.columns[2]).toBe(columns[2]);
  });

  test("a saved choice overrides the default visibility, others keep it", () => {
    const initialState = {
      sorting: { sortModel: [] },
      columns: { columnVisibilityModel: { memo: false, amount: false } },
    };
    const saved = { hidden: { memo: false, date: true, gone: true } };
    const result = applyLayout(saved, columns, initialState);
    expect(result.initialState.columns.columnVisibilityModel).toEqual({
      memo: true,
      amount: false,
      date: false,
    });
    expect(result.initialState.sorting).toEqual({ sortModel: [] });
  });

  test("a column that can't be hidden stays shown", () => {
    const result = applyLayout({ hidden: { actions: true } }, columns, {});
    expect(result.initialState.columns.columnVisibilityModel).toEqual({});
  });

  test("restores pinned columns that still exist", () => {
    const saved = { pinned: { left: ["date", "gone"], right: ["actions"] } };
    expect(applyLayout(saved, columns, {}).initialState.pinnedColumns).toEqual({
      left: ["date"],
      right: ["actions"],
    });
  });

  test("leaves pinning alone when none is saved", () => {
    const result = applyLayout({ widths: { date: 90 } }, columns, {});
    expect(result.initialState).not.toHaveProperty("pinnedColumns");
  });
});

describe("the changes to store", () => {
  test("withWidth rounds, and skips MUI's columns", () => {
    expect(withWidth(null, "memo", 260.4)).toEqual({ widths: { memo: 260 } });
    expect(withWidth({ order: ["a"] }, "__check__", 60)).toEqual({
      order: ["a"],
    });
  });

  test("withVisibilityChange records only what changed, either way", () => {
    const before = { memo: false, date: true };
    const after = { memo: true, amount: false, date: true };
    expect(withVisibilityChange(null, before, after)).toEqual({
      hidden: { memo: false, amount: true },
    });
  });

  test("withVisibilityChange keeps a choice set back to the default", () => {
    // An automatic column needs it: its choice must keep beating the app's
    const layout = { hidden: { memo: true } };
    expect(
      withVisibilityChange(layout, { memo: false }, { memo: true }),
    ).toEqual({ hidden: { memo: false } });
  });

  test("withVisibilityChange ignores MUI's columns and no change", () => {
    expect(withVisibilityChange(null, {}, { __check__: false })).toEqual({});
    const layout = { widths: { a: 1 } };
    expect(withVisibilityChange(layout, { a: true }, {})).toEqual(layout);
  });

  test("savedVisibility is the user's choice, if any", () => {
    const saved = { hidden: { a: true, b: false, c: "yes" } };
    expect(savedVisibility(saved, "a")).toBe(false);
    expect(savedVisibility(saved, "b")).toBe(true);
    expect(savedVisibility(saved, "c")).toBeUndefined();
    expect(savedVisibility(null, "a")).toBeUndefined();
  });

  test("withMovedColumn places it after its new left neighbour", () => {
    const grid = ["__check__", "date", "amount", "memo", "actions"];
    expect(withMovedColumn(null, fields, "amount", grid, {}).order).toEqual([
      "date",
      "amount",
      "memo",
      "actions",
    ]);
  });

  test("withMovedColumn to the front", () => {
    const grid = ["__check__", "amount", "date", "memo", "actions"];
    expect(withMovedColumn(null, fields, "amount", grid, {}).order[0]).toBe(
      "amount",
    );
  });

  test("withMovedColumn doesn't save a move it wasn't told about", () => {
    // The assistant moved `actions` to the front; the user then drags `date`
    // after `memo`. `actions` stays where the saved order has it.
    const grid = ["actions", "memo", "date", "amount"];
    expect(withMovedColumn(null, fields, "date", grid, {}).order).toEqual([
      "memo",
      "date",
      "amount",
      "actions",
    ]);
  });

  test("withMovedColumn skips a pinned neighbour", () => {
    // `actions` is pinned left, so `amount` is first of the unpinned columns
    const grid = ["actions", "amount", "date", "memo"];
    const pinned = { left: ["actions"] };
    expect(withMovedColumn(null, fields, "amount", grid, pinned).order[0]).toBe(
      "amount",
    );
  });

  test("withMovedColumn drops an order back at the default", () => {
    const layout = {
      order: ["amount", "date", "memo", "actions"],
      widths: { a: 1 },
    };
    // `amount` is dragged back between `memo` and `actions`
    const grid = ["date", "memo", "amount", "actions"];
    expect(withMovedColumn(layout, fields, "amount", grid, {})).toEqual({
      widths: { a: 1 },
    });
  });

  test("withMovedColumn ignores a pinned column and MUI's columns", () => {
    const layout = { widths: { a: 1 } };
    expect(
      withMovedColumn(layout, fields, "date", fields, { left: ["date"] }),
    ).toEqual(layout);
    expect(withMovedColumn(layout, fields, "__check__", fields, {})).toEqual(
      layout,
    );
  });

  test("withPinned leaves out MUI's columns, and keeps an empty model", () => {
    expect(
      withPinned(null, { left: ["__formula_row_number__", "date"] }),
    ).toEqual({ pinned: { left: ["date"], right: [] } });
    expect(
      withPinned(
        { pinned: { left: ["date"], right: [] } },
        { left: ["__formula_row_number__"] },
      ),
      // so unpinning a column the page pins by default is remembered
    ).toEqual({ pinned: { left: [], right: [] } });
  });
});
