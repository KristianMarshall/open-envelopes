// The saved layout of a table, as pure functions: `applyLayout` lays it over
// the page's columns, and the `with...` functions return it with one of the
// user's changes. `useSavedGridLayout` calls them.
//
// A layout holds only what the user changed:
//   { order: [fields], widths: { field: px }, hidden: { field: true|false },
//     pinned: { left: [fields], right: [fields] } }
// `hidden` is the user's choice for that column, either way: it wins over the
// page's default and over a column the app shows or hides itself.

// MUI's own columns (__check__, the grouping column, the formula row numbers)
// are never saved or moved
const isPageColumn = (field) => !field.startsWith("__");

const sameList = (a, b) =>
  a.length === b.length && a.every((field, index) => field === b[index]);

/**
 * The saved order for today's columns: a column that no longer exists is
 * dropped, and a new one goes after the column it follows by default.
 */
function orderedFields(saved, fields) {
  const stored = Array.isArray(saved?.order) ? saved.order : [];
  const order = [...new Set(stored)].filter((field) => fields.includes(field));
  fields.forEach((field, index) => {
    if (order.includes(field)) return;
    order.splice(
      index === 0 ? 0 : order.indexOf(fields[index - 1]) + 1,
      0,
      field,
    );
  });
  return order;
}

const savedWidth = (saved, field) => {
  const width = saved?.widths?.[field];
  return Number.isFinite(width) && width > 0 ? width : undefined;
};

/** The user's choice for a column: true shown, false hidden, else undefined */
export function savedVisibility(saved, field) {
  const hidden = saved?.hidden?.[field];
  return typeof hidden === "boolean" ? !hidden : undefined;
}

function savedVisibilityModel(saved, columns) {
  const model = {};
  for (const column of columns) {
    const visible = savedVisibility(saved, column.field);
    // A column that can't be hidden stays shown
    if (visible !== undefined && column.hideable !== false)
      model[column.field] = visible;
  }
  return model;
}

function savedPinned(saved, columns) {
  if (!saved?.pinned) return undefined;
  const known = (side) =>
    (Array.isArray(saved.pinned[side]) ? saved.pinned[side] : []).filter(
      (field) => columns.some((column) => column.field === field),
    );
  return { left: known("left"), right: known("right") };
}

/**
 * The page's columns and initial state with a saved layout laid over them.
 * Order and widths go on the columns themselves, since MUI rebuilds both from
 * the `columns` prop whenever it is a new array. With nothing saved it returns
 * what it was given.
 */
export function applyLayout(saved, columns, initialState) {
  if (!saved) return { columns, initialState };
  const byField = new Map(columns.map((column) => [column.field, column]));
  const laidOut = orderedFields(
    saved,
    columns.map((column) => column.field),
  ).map((field) => {
    const width = savedWidth(saved, field);
    const column = byField.get(field);
    // `flex` would ignore the width
    return width === undefined ? column : { ...column, width, flex: 0 };
  });
  const pinned = savedPinned(saved, columns);
  return {
    columns: laidOut,
    initialState: {
      ...initialState,
      columns: {
        ...initialState?.columns,
        columnVisibilityModel: {
          ...initialState?.columns?.columnVisibilityModel,
          ...savedVisibilityModel(saved, columns),
        },
      },
      ...(pinned && { pinnedColumns: pinned }),
    },
  };
}

export function withWidth(layout, field, width) {
  if (!isPageColumn(field)) return layout ?? {};
  return {
    ...layout,
    widths: { ...layout?.widths, [field]: Math.round(width) },
  };
}

/** Records the columns whose visibility differs between the two models */
export function withVisibilityChange(layout, before, after) {
  const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter(isPageColumn)
    .filter((field) => (before[field] ?? true) !== (after[field] ?? true));
  if (changed.length === 0) return layout ?? {};
  return {
    ...layout,
    hidden: {
      ...layout?.hidden,
      ...Object.fromEntries(
        changed.map((field) => [field, after[field] === false]),
      ),
    },
  };
}

/**
 * Records a column the user dragged. It moves within the saved order, after
 * the unpinned column now on its left, so a move the user didn't make (the
 * assistant's) isn't saved with it. An order back at the default is dropped,
 * so a later default reaches this table.
 *
 * @param {object|null} layout
 * @param {string[]} defaultFields - the page's columns, in the page's order
 * @param {string} field - the column that moved
 * @param {string[]} gridFields - the grid's current order, MUI's columns too
 * @param {{left?: string[], right?: string[]}} pinned - the grid's pinned model
 */
export function withMovedColumn(
  layout,
  defaultFields,
  field,
  gridFields,
  pinned,
) {
  const isPinned = (name) =>
    pinned.left?.includes(name) || pinned.right?.includes(name);
  // A pinned column's place is in the pinned model
  if (isPinned(field) || !defaultFields.includes(field)) return layout ?? {};

  const order = orderedFields(layout, defaultFields).filter(
    (name) => name !== field,
  );
  const leftNeighbour = gridFields
    .slice(0, gridFields.indexOf(field))
    .filter((name) => order.includes(name) && !isPinned(name))
    .at(-1);
  order.splice(
    leftNeighbour === undefined ? 0 : order.indexOf(leftNeighbour) + 1,
    0,
    field,
  );

  const next = { ...layout, order };
  if (sameList(order, defaultFields)) delete next.order;
  return next;
}

export function withPinned(layout, model) {
  const left = (model.left ?? []).filter(isPageColumn);
  const right = (model.right ?? []).filter(isPageColumn);
  const next = { ...layout };
  if (left.length > 0 || right.length > 0) next.pinned = { left, right };
  else delete next.pinned;
  return next;
}
