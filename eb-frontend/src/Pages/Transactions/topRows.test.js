import { describe, expect, test } from "vitest";
import { DateTime } from "luxon";
import { arrangeTopRows } from "./topRows";

const transaction = (transactionID, transactionDate, values) => ({
  transactionID,
  transactionDate,
  transactionAmt: -10,
  transactionPending: 0,
  ...values,
});
const rows = [
  transaction(1, "2022-12-19", { transactionPending: 1 }),
  transaction(2, "2022-12-17"),
  transaction(3, "2022-11-24", { transactionPending: 1, transactionAmt: -5.5 }),
  transaction(4, "2022-12-01"),
];
const arrange = (options) => {
  const { top, onOtherPages, ...lines } = arrangeTopRows(options?.rows ?? rows, {
    getRowId: (row) => row.gridRowID ?? row.transactionID,
    addedIds: [],
    pendingOpen: false,
    addedPage: 0,
    pendingPage: 0,
    pageSize: 5,
    isSummarised: false,
    isFiltered: false,
    now: DateTime.fromISO("2022-12-20T09:00"),
    ...options,
  });
  const idsOf = (some) => some.map((row) => row.transactionID);
  return { ids: idsOf(top), others: idsOf(onOtherPages), ...lines };
};

describe("arrangeTopRows", () => {
  test("a folded pending line says how many, how much and how old, and holds no row", () => {
    const { ids, added, pending } = arrange();
    expect(ids).toEqual([]);
    expect(added).toBeNull();
    expect(pending).toMatchObject({
      count: 2,
      total: -15.5,
      oldestDays: 26,
      isOpen: false,
    });
  });

  test("an open one holds them, oldest first, under what was just added", () => {
    const { ids, added } = arrange({ addedIds: [4, 2], pendingOpen: true });
    expect(ids).toEqual([4, 2, 3, 1]);
    expect(added.count).toBe(2);
  });

  test("a pending row just added is only under Just added", () => {
    const { ids, pending } = arrange({ addedIds: [1], pendingOpen: true });
    expect(ids).toEqual([1, 3]);
    expect(pending.count).toBe(1);
  });

  test("an added row that is gone (undone) is left out until it is back", () => {
    expect(arrange({ addedIds: [9] })).toMatchObject({ ids: [], added: null });
  });

  test("a section shows a page, and falls back to its last one", () => {
    const { ids, added } = arrange({
      addedIds: [4, 3, 2],
      pageSize: 2,
      addedPage: 5,
    });
    expect(ids).toEqual([2]);
    expect(added).toMatchObject({ page: 1, lastPage: 1, from: 3, to: 3 });
  });

  test("an open section keeps the rows of its other pages out of the table", () => {
    const pages = { addedIds: [4, 2], pageSize: 1 };
    // Folded, pending ones are the table's
    expect(arrange(pages).others).toEqual([2]);
    expect(arrange({ ...pages, pendingOpen: true })).toMatchObject({
      ids: [4, 3],
      others: [2, 1],
    });
    // A search is answered by the table
    expect(
      arrange({ ...pages, pendingOpen: true, isFiltered: true }).others,
    ).toEqual([]);
  });

  test("a search closes the pending line and keeps what was just added", () => {
    expect(
      arrange({ addedIds: [2], pendingOpen: true, isFiltered: true }),
    ).toMatchObject({ ids: [2], pending: null });
  });

  test("a grouped or totalled table only keeps rows not saved yet", () => {
    const unsaved = transaction(-1, "2022-12-20", { newRow: true });
    expect(
      arrange({
        rows: [...rows, unsaved],
        addedIds: [-1, 2],
        pendingOpen: true,
        isSummarised: true,
      }),
    ).toEqual({ ids: [-1], others: [], added: null, pending: null });
  });

  test("dates picked in the grid count like the server's", () => {
    const { pending } = arrange({
      rows: [
        transaction(5, DateTime.fromISO("2022-12-05T18:30"), {
          transactionPending: 1,
        }),
      ],
    });
    expect(pending.oldestDays).toBe(15);
  });
});
