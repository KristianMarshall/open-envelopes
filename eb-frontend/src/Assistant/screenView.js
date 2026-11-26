// What the read_screen tool answers (backend: tools/browser.js): the page the
// user is on and, when it has a grid registered with useAssistantGrid, that
// grid's view and the rows on its current page as the user sees them. Pure:
// browserTools.js reads the grid's state and formatted cells and hands them
// here, which names columns by their headers, filter options by their names,
// and keeps at most MAX_ROWS rows.
import { dataColumns, optionsOf } from "./gridView";

export const MAX_ROWS = 30;

const NO_TABLE =
  "This page has no table read_screen can read; look its figures up with the read tools.";

// A cell or filter value as JSON the model reads: text and numbers as they
// are, dates as yyyy-MM-dd, nothing for an empty one
const plain = (value) => {
  if (value === undefined || value === null || value === "") return undefined;
  if (Array.isArray(value)) return value.map(plain);
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value?.toISODate === "function") return value.toISODate();
  if (typeof value === "object") return String(value);
  return value;
};

// A filter's value with option IDs turned into the names the user sees
const filterValue = (column, value) => {
  const options = column && optionsOf(column);
  if (!options) return plain(value);
  const label = (id) => options.find((option) => option.value === id)?.label ?? id;
  return Array.isArray(value) ? value.map(label) : label(value);
};

/**
 * @param {{ name, path, layout }} page - pageContext.js
 * @param {object | null} grid - null when the page has no registered grid, else
 *   { name, listView, filterModel, sortModel, rowGrouping, aggregation,
 *     matchingRows, columns (the visible column definitions),
 *     rows: [{ group?: { label, depth, size }, values: { [field]: formatted } }] }
 * @returns {object} the tool's output
 */
export const describeScreen = (page, grid) => {
  if (!grid) return { page, table: null, note: NO_TABLE };
  const columns = dataColumns(grid.columns);
  const byField = new Map(grid.columns.map((column) => [column.field, column]));
  const header = (field) => byField.get(field)?.headerName ?? field;
  const rows = grid.rows.slice(0, MAX_ROWS).map(({ group, values }) => {
    const cells = Object.fromEntries(
      columns
        .map((column) => [column.headerName ?? column.field, plain(values[column.field])])
        .filter(([, value]) => value !== undefined),
    );
    return group
      ? { group: plain(group.label) ?? "(none)", level: group.depth, rowsInGroup: group.size, ...cells }
      : cells;
  });
  const { items = [], logicOperator, quickFilterValues = [] } = grid.filterModel;
  return {
    page,
    table: {
      name: grid.name,
      listView: grid.listView,
      filters: items.map(({ field, operator, value }) => ({
        column: header(field),
        field,
        operator,
        ...(plain(value) !== undefined && { value: filterValue(byField.get(field), value) }),
      })),
      ...(items.length > 1 && { filterOperator: logicOperator ?? "and" }),
      search: quickFilterValues.filter(Boolean).join(" "),
      sorting: grid.sortModel.map(({ field, sort }) => ({
        column: header(field),
        field,
        direction: sort,
      })),
      grouping: grid.rowGrouping.map(header),
      aggregation: Object.fromEntries(
        Object.entries(grid.aggregation).map(([field, fn]) => [header(field), fn]),
      ),
      matchingRows: grid.matchingRows,
      columns: columns.map((column) => column.headerName ?? column.field),
      rows,
      ...(grid.rows.length > MAX_ROWS && {
        note: `The screen shows ${grid.rows.length} rows; these are the first ${MAX_ROWS}.`,
      }),
    },
  };
};
