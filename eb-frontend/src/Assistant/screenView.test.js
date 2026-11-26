import { DateTime } from "luxon";
import { expect, test } from "vitest";
import { describeScreen, MAX_ROWS } from "./screenView";

const page = { name: "transactions", path: "/transactions", layout: "beside" };

const envelopes = [
  { categoryID: 5, categoryName: "Groceries" },
  { categoryID: 6, categoryName: "Fun" },
];
const columns = [
  { field: "__check__", type: "custom", headerName: "" },
  { field: "transactionDate", type: "date", headerName: "Date" },
  { field: "transactionAmt", type: "number", headerName: "Amount" },
  {
    field: "categoryID",
    type: "singleSelect",
    headerName: "Envelope",
    valueOptions: envelopes,
    getOptionValue: (option) => option.categoryID,
    getOptionLabel: (option) => option.categoryName,
  },
  { field: "transactionMemo", type: "string", headerName: "Memo" },
  { field: "actions", type: "actions", headerName: "Actions" },
];
const grid = (more) => ({
  name: "transactions",
  listView: false,
  filterModel: { items: [] },
  sortModel: [],
  rowGrouping: [],
  aggregation: {},
  matchingRows: 0,
  columns,
  rows: [],
  ...more,
});

test("a page without a grid says so", () => {
  expect(describeScreen(page, null)).toEqual({
    page,
    table: null,
    note: expect.stringMatching(/no table .* read tools/),
  });
});

test("the view names columns by header and options by name", () => {
  const { table } = describeScreen(
    page,
    grid({
      filterModel: {
        items: [
          { field: "categoryID", operator: "isAnyOf", value: [5, 6] },
          { field: "transactionAmt", operator: ">", value: 100 },
          { field: "transactionMemo", operator: "isNotEmpty" },
        ],
        logicOperator: "or",
        quickFilterValues: ["coffee", "shop"],
      },
      sortModel: [{ field: "transactionDate", sort: "desc" }],
      rowGrouping: ["categoryID"],
      aggregation: { transactionAmt: "sum" },
      matchingRows: 12,
    }),
  );
  expect(table.filters).toEqual([
    { column: "Envelope", field: "categoryID", operator: "isAnyOf", value: ["Groceries", "Fun"] },
    { column: "Amount", field: "transactionAmt", operator: ">", value: 100 },
    { column: "Memo", field: "transactionMemo", operator: "isNotEmpty" },
  ]);
  expect(table.filterOperator).toBe("or");
  expect(table.search).toBe("coffee shop");
  expect(table.sorting).toEqual([{ column: "Date", field: "transactionDate", direction: "desc" }]);
  expect(table.grouping).toEqual(["Envelope"]);
  expect(table.aggregation).toEqual({ Amount: "sum" });
  expect(table.matchingRows).toBe(12);
  // The checkbox and actions aren't data
  expect(table.columns).toEqual(["Date", "Amount", "Envelope", "Memo"]);
});

test("rows are the formatted cells, empty ones left out, groups with their size", () => {
  const { table } = describeScreen(
    page,
    grid({
      rows: [
        {
          group: { label: "Groceries", depth: 0, size: 3 },
          values: { transactionDate: "", transactionAmt: "-$50.00", categoryID: "" },
        },
        {
          values: {
            __check__: false,
            transactionDate: "Mon, Dec 19, 2022",
            transactionAmt: "-$12.50",
            categoryID: "Groceries",
            transactionMemo: null,
            actions: "x",
          },
        },
        { values: { transactionDate: DateTime.fromISO("2022-12-18"), transactionAmt: 4 } },
      ],
    }),
  );
  expect(table.rows).toEqual([
    { group: "Groceries", level: 0, rowsInGroup: 3, Amount: "-$50.00" },
    { Date: "Mon, Dec 19, 2022", Amount: "-$12.50", Envelope: "Groceries" },
    { Date: "2022-12-18", Amount: 4 },
  ]);
  expect(table.note).toBeUndefined();
  expect(table.filterOperator).toBeUndefined();
});

test(`at most ${MAX_ROWS} rows, with a note saying how many are on screen`, () => {
  const rows = Array.from({ length: 40 }, (_, index) => ({ values: { transactionAmt: index } }));
  const { table } = describeScreen(page, grid({ rows, listView: true }));
  expect(table.rows).toHaveLength(MAX_ROWS);
  expect(table.listView).toBe(true);
  expect(table.note).toBe(`The screen shows 40 rows; these are the first ${MAX_ROWS}.`);
});
