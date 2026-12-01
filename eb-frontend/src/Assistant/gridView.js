// Turns the set_grid_view tool's input into Data Grid Premium's own
// PromptResponse (the shape its AI Assistant applies to a grid), checking it
// against the grid's columns so the model gets a message it can correct from.
// Envelope, account, vendor and item columns hold IDs, so the model names the
// option as the user sees it and this finds the ID (a "singleSelect" column's
// valueOptions, read the way the grid reads them). A chart becomes the
// response's `chart` (its categories and series) with the rows grouped by its
// categories; browserTools.js sets the chart's type, which isn't part of it.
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
export const optionsOf = (column) => {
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

// The grid's one grouping column (MUI's default "single" mode). Sorting the
// grouped column itself doesn't reorder the groups; sorting this one does.
const GROUPING_FIELD = "__row_group_by_columns_group__";

// A chart's categories and series as fields; a chart groups the rows by its
// categories and adds up its series, like the grid's own charts panel
const chartFields = (columns, { type, dimensions, values }) => {
  const dimensionFields = dimensions.map(
    (field) => findColumn(columns, field, "Chart dimensions").field,
  );
  const valueFields = values.map((field) => {
    const column = findColumn(columns, field, "Chart values");
    if (column.type !== "number")
      throw new Error(
        `Chart values: ${column.field} isn't a number column. Number columns: ${dataColumns(
          columns,
        )
          .filter((candidate) => candidate.type === "number")
          .map((candidate) => candidate.field)
          .join(", ")}.`,
      );
    if (dimensionFields.includes(column.field))
      throw new Error(
        `Chart: ${column.field} can't be both a dimension and a value.`,
      );
    return column.field;
  });
  if (type === "pie" && dimensionFields.length > 1)
    throw new Error("Chart: a pie chart takes one dimension.");
  return { dimensions: dimensionFields, values: valueFields };
};

// The IDs of the filter items the page itself keeps on its grid (the
// Portfolio's account, and the security of its holding view). The grid's AI
// Assistant replaces the whole filter model, so browserTools.js puts these
// back after a view.
export const PAGE_FILTER_ID = "pageFilter";
export const HOLDING_FILTER_ID = "pageFilter:holding";

/**
 * The page's own filter items in the grid's filter model.
 *
 * @throws {Error} for "or", which would let rows of other accounts or
 *   securities through
 */
export const pageFiltersOf = (filterModel, { filterOperator }) => {
  const items = filterModel.items.filter(({ id }) =>
    String(id).startsWith(PAGE_FILTER_ID),
  );
  if (items.length && filterOperator === "or")
    throw new Error(
      'The page shows one account or holding, so filters can\'t combine with "or". Use "and".',
    );
  return items;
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
    aggregation = {},
    pivoting,
  } = input;
  if (input.chart && pivoting)
    throw new Error("A chart can't be combined with pivoting; leave pivoting out.");
  const chart = input.chart ? chartFields(columns, input.chart) : null;
  // A chart's rows are grouped by its dimensions (MUI regroups them anyway)
  const grouping = chart
    ? chart.dimensions
    : (input.grouping ?? []).map(
        (field) => findColumn(columns, field, "Grouping").field,
      );
  const sortOf = (what) => ({ column, direction }) => ({
    column: findColumn(columns, column, what).field,
    direction,
  });
  // A chart with no sorting runs along its categories (months in order)
  const sorts = sorting.length
    ? sorting.map(sortOf("Sorting"))
    : chart
      ? [{ column: chart.dimensions[0], direction: "asc" }]
      : [];
  const groupSorted = sorts.map((sort) =>
    grouping.includes(sort.column) ? { ...sort, column: GROUPING_FIELD } : sort,
  );
  const aggregations = Object.fromEntries(
    Object.entries(aggregation).map(([field, fn]) => [
      checkAggregation(columns, field, fn),
      fn,
    ]),
  );
  // A chart's values are totals unless the call says otherwise
  for (const field of chart?.values ?? [])
    aggregations[field] = aggregations[field] ?? "sum";
  return {
    conversationId: "budget-assistant",
    select: -1,
    filters: filters.map(toFilter(columns)),
    filterOperator,
    sorting: groupSorted.filter(
      (sort, index) =>
        groupSorted.findIndex((other) => other.column === sort.column) === index,
    ),
    grouping: grouping.map((field) => ({ column: field })),
    aggregation: aggregations,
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
    chart,
  };
};
