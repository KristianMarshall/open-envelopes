// Turns the set_grid_view tool's input into Data Grid Premium's own
// PromptResponse (the shape its AI Assistant applies to a grid), checking it
// against the grid's columns so the model gets a message it can correct from.
// Envelope, account, vendor and item columns hold IDs, so the model names the
// option as the user sees it and this finds the ID (a "singleSelect" column's
// valueOptions, read the way the grid reads them).
// Pure: assistantGrids.js applies the response to the open grid.

// Columns that aren't data: the checkbox and actions, the new-row flag, list view's
const HIDDEN_FIELDS = new Set(["newRow", "listColumn"]);

/** The columns the model may name. */
export const dataColumns = (columns) =>
  columns.filter(
    (column) =>
      column.type !== "actions" &&
      !column.field.startsWith("__") &&
      !HIDDEN_FIELDS.has(column.field),
  );

/** A singleSelect column's options as { value, label }, however it defines them. */
const optionsOf = (column) => {
  if (column.type !== "singleSelect" || !Array.isArray(column.valueOptions))
    return null;
  const getValue = column.getOptionValue ?? ((option) => option.value);
  const getLabel = column.getOptionLabel ?? ((option) => option.label);
  return column.valueOptions.map((option) =>
    typeof option === "object"
      ? { value: getValue(option), label: String(getLabel(option)) }
      : { value: option, label: String(option) },
  );
};

const AGGREGATIONS_FOR = {
  number: ["sum", "avg", "min", "max", "size"],
  date: ["min", "max", "size"],
};

const operatorsOf = (column) =>
  (column.filterOperators ?? []).map((operator) => operator.value);

/** What the model is told about each column. */
export const describeColumns = (columns) =>
  dataColumns(columns).map((column) => {
    const options = optionsOf(column);
    return {
      field: column.field,
      header: column.headerName ?? column.field,
      type: column.type ?? "string",
      operators: operatorsOf(column),
      ...(options && { options: options.slice(0, 60).map((option) => option.label) }),
    };
  });

const findColumn = (columns, field, what) => {
  const column = dataColumns(columns).find(
    (candidate) => candidate.field === field,
  );
  if (!column)
    throw new Error(
      `${what}: there is no column "${field}". Columns: ${dataColumns(columns)
        .map((candidate) => candidate.field)
        .join(", ")}.`,
    );
  return column;
};

// An option's ID from the name the user sees (case does not matter)
const optionValue = (column, name) => {
  const options = optionsOf(column);
  const wanted = String(name).trim().toLowerCase();
  const found = options.find((option) => option.label.toLowerCase() === wanted);
  if (!found)
    throw new Error(
      `${column.field} has no option named "${name}". Options: ${options
        .slice(0, 60)
        .map((option) => option.label)
        .join(", ")}.`,
    );
  return found.value;
};

const NO_VALUE_OPERATORS = ["isEmpty", "isNotEmpty"];

// The filter value the grid's own operators expect: option IDs for a
// singleSelect column, "true"/"false" text for a yes/no column (the grid
// ignores a boolean false), numbers and dates as they are
const filterValue = (column, { operator, value }) => {
  if (NO_VALUE_OPERATORS.includes(operator)) return undefined;
  if (value === undefined || value === null || value === "")
    throw new Error(`The ${column.field} filter "${operator}" needs a value.`);
  if (optionsOf(column))
    return Array.isArray(value)
      ? value.map((name) => optionValue(column, name))
      : optionValue(column, value);
  if (column.type === "boolean") return String(value);
  return value;
};

const toFilter = (columns) => (filter) => {
  const column = findColumn(columns, filter.column, "Filter");
  const operators = operatorsOf(column);
  if (!operators.includes(filter.operator))
    throw new Error(
      `Filter: "${filter.operator}" doesn't work on ${column.field} (${column.type ?? "string"}). Operators: ${operators.join(", ")}.`,
    );
  if (filter.operator === "isAnyOf" && !Array.isArray(filter.value))
    throw new Error('Filter: "isAnyOf" needs a list of values.');
  return {
    column: column.field,
    operator: filter.operator,
    value: filterValue(column, filter),
  };
};

const checkAggregation = (columns, field, fn) => {
  const column = findColumn(columns, field, "Aggregation");
  const allowed = AGGREGATIONS_FOR[column.type] ?? ["size"];
  if (!allowed.includes(fn))
    throw new Error(
      `Aggregation: ${column.field} (${column.type ?? "string"}) supports ${allowed.join(", ")}, not ${fn}.`,
    );
  return column.field;
};

/**
 * @param {object} input - the tool's arguments (see tools/browser.js)
 * @param {Array} columns - the grid's column definitions
 * @returns {object} a Data Grid Premium PromptResponse
 * @throws {Error} naming what is wrong, for the model
 */
export const toPromptResponse = (input, columns) => {
  const {
    filters = [],
    filterOperator,
    sorting = [],
    grouping = [],
    aggregation = {},
    pivoting,
  } = input;
  const sortOf = (what) => ({ column, direction }) => ({
    column: findColumn(columns, column, what).field,
    direction,
  });
  return {
    conversationId: "budget-assistant",
    select: -1,
    filters: filters.map(toFilter(columns)),
    filterOperator,
    sorting: sorting.map(sortOf("Sorting")),
    grouping: grouping.map((field) => ({
      column: findColumn(columns, field, "Grouping").field,
    })),
    aggregation: Object.fromEntries(
      Object.entries(aggregation).map(([field, fn]) => [
        checkAggregation(columns, field, fn),
        fn,
      ]),
    ),
    pivoting: pivoting
      ? {
          rows: pivoting.rows.map(
            (field) => findColumn(columns, field, "Pivot rows").field,
          ),
          columns: pivoting.columns.map(sortOf("Pivot columns")),
          values: pivoting.values.map(({ column, function: fn }) => ({
            [checkAggregation(columns, column, fn)]: fn,
          })),
        }
      : {},
    chart: null,
  };
};
