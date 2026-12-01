import { expect, test } from "vitest";
import {
  describeColumns,
  HOLDING_FILTER_ID,
  PAGE_FILTER_ID,
  pageFiltersOf,
  toPromptResponse,
} from "./gridView";

const operators = (...values) => values.map((value) => ({ value }));
const columns = [
  { field: "__check__", type: "checkboxSelection" },
  {
    field: "transactionDate",
    headerName: "Date",
    type: "date",
    filterOperators: operators("is", "after", "before"),
  },
  {
    field: "transactionAmt",
    headerName: "Amount",
    type: "number",
    filterOperators: operators("=", ">", "<"),
  },
  {
    field: "categoryID",
    headerName: "Envelope",
    type: "singleSelect",
    filterOperators: operators("is", "not", "isAnyOf"),
    getOptionValue: (option) => option.categoryID,
    getOptionLabel: (option) => option.categoryName,
    valueOptions: [
      { categoryID: 5, categoryName: "Groceries" },
      { categoryID: 6, categoryName: "Rent" },
    ],
  },
  {
    field: "transactionMemo",
    type: "string",
    filterOperators: operators("contains", "isEmpty"),
  },
  {
    field: "transactionPending",
    type: "boolean",
    filterOperators: operators("is"),
  },
  { field: "newRow", type: "boolean", filterOperators: operators("is") },
  { field: "Actions", type: "actions" },
];

test("describes the data columns only, with option names for IDs", () => {
  const described = describeColumns(columns);
  expect(described.map((column) => column.field)).toEqual([
    "transactionDate",
    "transactionAmt",
    "categoryID",
    "transactionMemo",
    "transactionPending",
  ]);
  expect(described[2]).toMatchObject({
    header: "Envelope",
    options: ["Groceries", "Rent"],
  });
});

test("an empty input is a plain view in the shape of PromptResponse", () => {
  expect(toPromptResponse({}, columns)).toEqual({
    conversationId: "budget-assistant",
    select: -1,
    filters: [],
    filterOperator: undefined,
    sorting: [],
    grouping: [],
    aggregation: {},
    pivoting: {},
    chart: null,
  });
});

test("filters turn option names into IDs and boolean values into text", () => {
  const response = toPromptResponse(
    {
      filters: [
        { column: "transactionAmt", operator: ">", value: 100 },
        {
          column: "categoryID",
          operator: "isAnyOf",
          value: ["groceries", " Rent"],
        },
        { column: "categoryID", operator: "is", value: "Rent" },
        { column: "transactionPending", operator: "is", value: false },
        { column: "transactionMemo", operator: "isEmpty" },
      ],
      filterOperator: "or",
    },
    columns,
  );
  expect(response.filters).toEqual([
    { column: "transactionAmt", operator: ">", value: 100 },
    { column: "categoryID", operator: "isAnyOf", value: [5, 6] },
    { column: "categoryID", operator: "is", value: 6 },
    { column: "transactionPending", operator: "is", value: "false" },
    { column: "transactionMemo", operator: "isEmpty", value: undefined },
  ]);
  expect(response.filterOperator).toBe("or");
});

test("a wrong column, operator, option or value is an error the model can read", () => {
  const fails = (input, message) =>
    expect(() => toPromptResponse(input, columns)).toThrow(message);
  fails(
    { filters: [{ column: "amount", operator: ">", value: 1 }] },
    /no column "amount".*transactionAmt/,
  );
  fails(
    { filters: [{ column: "newRow", operator: "is", value: true }] },
    /no column "newRow"/,
  );
  fails(
    { filters: [{ column: "transactionAmt", operator: "contains", value: 1 }] },
    /Operators: =, >, </,
  );
  fails(
    { filters: [{ column: "categoryID", operator: "is", value: "Fun" }] },
    /Options: Groceries, Rent/,
  );
  fails(
    { filters: [{ column: "categoryID", operator: "isAnyOf", value: "Rent" }] },
    /list of values/,
  );
  fails(
    { filters: [{ column: "transactionAmt", operator: ">" }] },
    /needs a value/,
  );
  fails(
    { sorting: [{ column: "nope", direction: "asc" }] },
    /Sorting: there is no column/,
  );
  fails({ grouping: ["nope"] }, /Grouping/);
});

test("sorting, grouping and aggregation follow PromptResponse", () => {
  const response = toPromptResponse(
    {
      sorting: [{ column: "transactionDate", direction: "desc" }],
      grouping: ["categoryID"],
      aggregation: { transactionAmt: "sum", transactionDate: "max" },
    },
    columns,
  );
  expect(response.sorting).toEqual([
    { column: "transactionDate", direction: "desc" },
  ]);
  expect(response.grouping).toEqual([{ column: "categoryID" }]);
  expect(response.aggregation).toEqual({
    transactionAmt: "sum",
    transactionDate: "max",
  });
  // Only numbers and dates can be added up or compared
  expect(() =>
    toPromptResponse({ aggregation: { transactionMemo: "sum" } }, columns),
  ).toThrow(/supports size/);
  expect(() =>
    toPromptResponse({ aggregation: { transactionDate: "sum" } }, columns),
  ).toThrow(/supports min, max, size/);
});

test("pivoting becomes PromptResponse's pivoting", () => {
  const response = toPromptResponse(
    {
      pivoting: {
        rows: ["categoryID"],
        columns: [{ column: "transactionDate", direction: "asc" }],
        values: [{ column: "transactionAmt", function: "sum" }],
      },
    },
    columns,
  );
  expect(response.pivoting).toEqual({
    rows: ["categoryID"],
    columns: [{ column: "transactionDate", direction: "asc" }],
    values: [{ transactionAmt: "sum" }],
  });
});

test("a chart groups the rows by its dimensions, totals its values and runs along them", () => {
  const response = toPromptResponse(
    {
      filters: [{ column: "transactionAmt", operator: "<", value: 0 }],
      grouping: ["transactionMemo"],
      chart: { type: "column", dimensions: ["categoryID"], values: ["transactionAmt"] },
    },
    columns,
  );
  expect(response.chart).toEqual({
    dimensions: ["categoryID"],
    values: ["transactionAmt"],
  });
  // The chart's dimensions replace the grouping (MUI would regroup anyway)
  expect(response.grouping).toEqual([{ column: "categoryID" }]);
  expect(response.aggregation).toEqual({ transactionAmt: "sum" });
  // Groups are sorted through MUI's grouping column, not the grouped one
  expect(response.sorting).toEqual([
    { column: "__row_group_by_columns_group__", direction: "asc" },
  ]);
  expect(response.filters).toHaveLength(1);
});

test("a chart keeps the call's own totals and sorting", () => {
  const response = toPromptResponse(
    {
      sorting: [
        { column: "categoryID", direction: "desc" },
        { column: "transactionDate", direction: "asc" },
      ],
      aggregation: { transactionAmt: "avg" },
      chart: { type: "bar", dimensions: ["categoryID"], values: ["transactionAmt"] },
    },
    columns,
  );
  expect(response.aggregation).toEqual({ transactionAmt: "avg" });
  expect(response.sorting).toEqual([
    { column: "__row_group_by_columns_group__", direction: "desc" },
    { column: "transactionDate", direction: "asc" },
  ]);
});

test("sorting a grouped column sorts its groups, chart or not", () => {
  const response = toPromptResponse(
    { grouping: ["categoryID"], sorting: [{ column: "categoryID", direction: "asc" }] },
    columns,
  );
  expect(response.sorting).toEqual([
    { column: "__row_group_by_columns_group__", direction: "asc" },
  ]);
});

test("a chart the grid can't draw is an error the model can read", () => {
  const fails = (chart, message, extra = {}) =>
    expect(() => toPromptResponse({ ...extra, chart }, columns)).toThrow(message);
  fails(
    { type: "column", dimensions: ["categoryID"], values: ["transactionMemo"] },
    /transactionMemo isn't a number column. Number columns: transactionAmt/,
  );
  fails(
    { type: "pie", dimensions: ["categoryID", "transactionDate"], values: ["transactionAmt"] },
    /pie chart takes one dimension/,
  );
  fails(
    { type: "column", dimensions: ["transactionAmt"], values: ["transactionAmt"] },
    /both a dimension and a value/,
  );
  fails(
    { type: "column", dimensions: ["envelope"], values: ["transactionAmt"] },
    /Chart dimensions: there is no column "envelope"/,
  );
  fails(
    { type: "column", dimensions: ["categoryID"], values: ["transactionAmt"] },
    /combined with pivoting/,
    { pivoting: { rows: ["categoryID"], columns: [], values: [] } },
  );
});

test("the page's own filters are found, and can't be combined with or", () => {
  const item = { id: PAGE_FILTER_ID, field: "portfolioAccountID", operator: "is", value: 2 };
  const holding = { id: HOLDING_FILTER_ID, field: "securityID", operator: "is", value: 5 };
  const model = { items: [{ id: 0, field: "activityType" }, item, holding] };
  expect(pageFiltersOf(model, {})).toEqual([item, holding]);
  expect(pageFiltersOf(model, { filterOperator: "and" })).toEqual([item, holding]);
  expect(() => pageFiltersOf(model, { filterOperator: "or" })).toThrow(/one account or holding/);
  // Without one, "or" is fine
  expect(pageFiltersOf({ items: [{ id: 0 }] }, { filterOperator: "or" })).toEqual([]);
});
