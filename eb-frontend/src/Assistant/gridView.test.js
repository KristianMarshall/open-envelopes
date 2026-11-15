import { expect, test } from "vitest";
import { describeColumns, toPromptResponse } from "./gridView";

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
