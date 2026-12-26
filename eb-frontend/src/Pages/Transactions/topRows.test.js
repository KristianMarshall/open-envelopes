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
  const { top, hidden, ...lines } = arrangeTopRows(options?.rows ?? rows, {
    getRowId: (row) => row.gridRowID ?? row.transactionID,
    suggestions: [],
    addedIds: [],
    openLine: null,
    addedPage: 0,
    linePage: 0,
    pageSize: 5,
    isSummarised: false,
    isFiltered: false,
    now: DateTime.fromISO("2022-12-20T09:00"),
    ...options,
  });
  const idsOf = (some) => some.map((row) => row.transactionID);
  return { ids: idsOf(top), hidden: idsOf(hidden), ...lines };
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
    const { ids, added } = arrange({ addedIds: [4, 2], openLine: "pending" });
    expect(ids).toEqual([4, 2, 3, 1]);
    expect(added.count).toBe(2);
  });

  test("a pending row just added is only under Just added", () => {
    const { ids, pending } = arrange({ addedIds: [1], openLine: "pending" });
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
    expect(arrange(pages).hidden).toEqual([2]);
    expect(arrange({ ...pages, openLine: "pending" })).toMatchObject({
      ids: [4, 3],
      hidden: [2, 1],
    });
    // A search is answered by the table
    expect(
      arrange({ ...pages, openLine: "pending", isFiltered: true }).hidden,
    ).toEqual([]);
  });

  test("a search closes the pending line and keeps what was just added", () => {
    expect(
      arrange({ addedIds: [2], openLine: "pending", isFiltered: true }),
    ).toMatchObject({ ids: [2], pending: null });
  });

  test("a grouped or totalled table only keeps rows not saved yet", () => {
    const unsaved = transaction(-1, "2022-12-20", { newRow: true });
    expect(
      arrange({
        rows: [...rows, unsaved],
        addedIds: [-1, 2],
        openLine: "pending",
        isSummarised: true,
      }),
    ).toEqual({
      ids: [-1],
      hidden: [],
      added: null,
      pending: null,
      upcoming: null,
    });
  });

  describe("pending rows dated after today", () => {
    const withUpcoming = [
      ...rows,
      transaction(5, "2023-01-01", { transactionPending: 1 }),
      transaction(6, "2022-12-21", { transactionPending: 1 }),
      transaction(7, "2022-12-20", { transactionPending: 1 }),
      transaction(8, "2022-12-28"), // not pending: in the table
    ];

    test("have a line of their own, and are out of the table while it is folded", () => {
      const { ids, hidden, pending, upcoming } = arrange({
        rows: withUpcoming,
      });
      expect(ids).toEqual([]);
      expect(hidden).toEqual([6, 5]);
      // Today's is pending
      expect(pending.count).toBe(3);
      expect(upcoming).toMatchObject({
        count: 2,
        total: -20,
        nextDate: "2022-12-21",
        isOpen: false,
      });
    });

    test("come soonest first while it is open, a page at a time", () => {
      const options = {
        rows: withUpcoming,
        openLine: "upcoming",
        pageSize: 1,
      };
      expect(arrange(options)).toMatchObject({
        ids: [6],
        hidden: [5],
        pending: { isOpen: false, page: 0 },
        upcoming: { isOpen: true, page: 0, lastPage: 1 },
      });
      expect(arrange({ ...options, linePage: 1 })).toMatchObject({
        ids: [5],
        hidden: [6],
        pending: { page: 0 },
        upcoming: { page: 1 },
      });
    });

    test("stay out of the table while pending is open", () => {
      expect(
        arrange({ rows: withUpcoming, openLine: "pending" }),
      ).toMatchObject({ ids: [3, 1, 7], hidden: [6, 5] });
    });

    test("are pending once their day comes", () => {
      const { hidden, pending, upcoming } = arrange({
        rows: withUpcoming,
        now: DateTime.fromISO("2022-12-21T00:01"),
      });
      expect(hidden).toEqual([5]);
      expect(pending.count).toBe(4);
      expect(upcoming.count).toBe(1);
    });

    test("are under Just added first, and in the table for a search or a total", () => {
      expect(
        arrange({ rows: withUpcoming, addedIds: [5] }),
      ).toMatchObject({ ids: [5], hidden: [6], upcoming: { count: 1 } });
      expect(
        arrange({ rows: withUpcoming, isFiltered: true }),
      ).toMatchObject({ hidden: [], upcoming: null });
      expect(
        arrange({ rows: withUpcoming, isSummarised: true }),
      ).toMatchObject({ hidden: [], upcoming: null });
    });
  });

  describe("suggested transactions", () => {
    const suggested = (gridRowID, transactionDate) => ({
      gridRowID,
      transactionDate,
      transactionAmt: -80,
      transactionPending: 0,
      suggestion: { reason: "Every month" },
    });
    const suggestions = [
      suggested("internet", "2022-12-22"),
      suggested("late", "2022-12-18"),
    ];
    const upcomingRow = transaction(5, "2022-12-21", { transactionPending: 1 });
    const gridIds = ({ top }) =>
      top.map((row) => row.gridRowID ?? row.transactionID);
    const arrangeRows = (options) =>
      arrangeTopRows([...rows, upcomingRow], {
        suggestions,
        getRowId: (row) => row.gridRowID ?? row.transactionID,
        addedIds: [],
        openLine: "upcoming",
        addedPage: 0,
        linePage: 0,
        pageSize: 5,
        isSummarised: false,
        isFiltered: false,
        now: DateTime.fromISO("2022-12-20T09:00"),
        ...options,
      });

    test("are among the upcoming ones by date, and not in their total", () => {
      const open = arrangeRows();
      expect(gridIds(open)).toEqual(["late", 5, "internet"]);
      expect(open.upcoming).toMatchObject({
        count: 3,
        suggested: 2,
        total: -10,
        nextDate: "2022-12-21",
      });
    });

    test("are nowhere while their line is folded, searched or summed", () => {
      const folded = arrangeRows({ openLine: null });
      expect(folded.top).toEqual([]);
      expect(folded.hidden).toEqual([upcomingRow]);
      expect(folded.upcoming.suggested).toBe(2);
      for (const change of [{ isFiltered: true }, { isSummarised: true }])
        expect(arrangeRows(change)).toMatchObject({
          top: [],
          hidden: [],
          upcoming: null,
        });
    });

    test("make a line of their own without upcoming ones", () => {
      const { upcoming } = arrange({ suggestions });
      expect(upcoming).toMatchObject({
        count: 2,
        suggested: 2,
        nextDate: "2022-12-18",
      });
    });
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
