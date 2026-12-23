// What the undo history knows about each table it can undo ("resource"), and
// how the three kinds of row steps run. Pure logic: no React. See
// `undoStack.js` for the stack itself and `resources/` for the resources.
//
// A resource is registered once, when the app starts, with
// `defineUndoResource(name, config)`. `name` is the table's name, the one SSE
// events carry. `config`:
//   - idField: the row's ID column on the server (e.g. "transactionID")
//   - ignoreFields: row fields that aren't data and are never undone
//   - save(row): persist an updated row
//   - restore(row): re-create a deleted row, with its original ID
//   - remove(row): delete a saved row
//   - removeMany(rows): optional; delete several saved rows in one request
//   - restoreMany(rows): optional; re-create several rows in one request, for
//     rows that can only come back together (a sale and the buy it needs)
//   - labels: { one, many }, for the step's label ("edit transaction")
//   - kinds: optional, `{ name: { verb, undo(resource, data), redo(resource,
//     data), touches(data) } }`, for an action that is more than a row change
//     (split). `touches` lists the rows it changes, `[{ table, id }]`, so
//     another session's change to any of them drops the step. They may use the
//     row helpers `editRows`, `restoreRows` and `removeRows` below. A count in
//     the label comes from `data.entries`, if the data has one; a kind that
//     needs its own words has `describe(data)`, which gives the whole label.
//
// Steps are data: `{ resource, kind, data: { entries } }`, with the kinds
// `edit`, `create` and `delete`. One entry is one row; a fill, a paste, a bulk
// delete or "Got Paid" is one step with several entries, applied all or
// nothing (a failure part-way puts the finished rows back). An entry holds the
// grid's row ID `id`, a snapshot of the saved `row`, the `index` it had in the
// grid (create, delete) and, for an edit, `changes: { field: { from, to } }`,
// so an undo writes back only the fields the edit changed.
//
// A grid that is open shows the result through a "view" (`registerUndoView`,
// done by `useUndoGrid`); with no view nothing needs showing, since a page
// fetches its rows when it opens.
import { DateTime } from "luxon";

const resources = new Map();
const views = new Map();

export const defineUndoResource = (name, config) =>
  resources.set(name, { ...config, name });
export const getResource = (name) => resources.get(name);

/**
 * Registers the open grid that shows `name`'s rows. `view` is `{ getRow(id), update(row),
 * insert(row, index), remove(row), focus(id, field) }`. Returns the function
 * that unregisters it.
 */
export function registerUndoView(name, view) {
  views.set(name, view);
  return () => {
    if (views.get(name) === view) views.delete(name);
  };
}

// Values are compared as a person would: a Luxon date and its ISO date string
// are the same value (a grid row holds either, depending on whether it was
// edited since it was loaded).
const comparable = (value) =>
  DateTime.isDateTime(value) ? value.toISODate() : value;
const sameValue = (a, b) =>
  JSON.stringify(comparable(a)) === JSON.stringify(comparable(b));

/** The fields that differ between a row's saved and original versions. */
export function changesOf(name, savedRow, originalRow) {
  const { ignoreFields } = getResource(name);
  const changes = {};
  for (const field of Object.keys(savedRow)) {
    if (ignoreFields.includes(field)) continue;
    if (!sameValue(originalRow[field], savedRow[field]))
      changes[field] = { from: originalRow[field], to: savedRow[field] };
  }
  return changes;
}

// Runs `apply` on every entry. If one fails the finished ones are put back
// with `revert`, so the step stays all or nothing for the server and the grid.
async function eachOrRevert(entries, apply, revert) {
  const done = [];
  try {
    for (const entry of entries) {
      await apply(entry, done.length);
      done.push(entry);
    }
  } catch (error) {
    for (const entry of done.reverse()) {
      try {
        await revert(entry);
      } catch {
        // best effort: the original error is the one to report
      }
    }
    throw error;
  }
}

// An edit writes `side` ("from" to undo, "to" to redo) of its changes over the
// open grid's current row (else the step's snapshot), so a change made outside
// the history isn't overwritten. Only the first row takes the focus.
async function applyEdit(resource, entry, side, focus) {
  const values = Object.fromEntries(
    Object.entries(entry.changes).map(([field, change]) => [
      field,
      change[side],
    ]),
  );
  const view = views.get(resource.name);
  const row = { ...(view?.getRow(entry.id) ?? entry.row), ...values };
  await resource.save(row);
  view?.update(row);
  if (focus) view?.focus(entry.id, Object.keys(entry.changes)[0]);
}

const removeRow = (resource) => async (entry) => {
  await resource.remove(entry.row);
  views.get(resource.name)?.remove(entry.row);
};
const restoreRow = (resource) => async (entry) => {
  await resource.restore(entry.row);
  await views.get(resource.name)?.insert(entry.row, entry.index);
};

// Delete in one request when the resource can; the grid follows afterwards
export async function removeRows(resource, entries) {
  if (!resource.removeMany || entries.length === 1)
    return eachOrRevert(entries, removeRow(resource), restoreRow(resource));
  await resource.removeMany(entries.map((entry) => entry.row));
  entries.forEach((entry) => views.get(resource.name)?.remove(entry.row));
}

// Rows are restored in their original order, so each lands at its own index;
// in one request when the resource can, and the grid follows afterwards
export async function restoreRows(resource, entries) {
  if (!resource.restoreMany || entries.length === 1)
    return eachOrRevert(entries, restoreRow(resource), removeRow(resource));
  await resource.restoreMany(entries.map((entry) => entry.row));
  for (const entry of entries)
    await views.get(resource.name)?.insert(entry.row, entry.index);
}

// An entry's index for a row that goes after every other row of an open grid
export const AT_END = Number.MAX_SAFE_INTEGER;

/**
 * Shows rows that were saved without the open grid of `name` (the
 * getting-started checklist's starter envelopes, a CSV import) in that grid, if one is open, at
 * their entries' indexes, in order. The grid keeps its own rows, so a page
 * already open wouldn't show them otherwise (its tab gets no SSE event).
 */
export async function showAddedRows(name, entries) {
  for (const entry of entries)
    await views.get(name)?.insert(entry.row, entry.index);
}

/** Takes rows that a step deleted in a request of its own out of the open grid. */
export const hideRemovedRows = (name, rows) =>
  rows.forEach((row) => views.get(name)?.remove(row));

export const editRows = (resource, entries, side, otherSide) =>
  eachOrRevert(
    entries,
    (entry, index) => applyEdit(resource, entry, side, index === 0),
    (entry) => applyEdit(resource, entry, otherSide, false),
  );

// Row kinds touch the rows of their entries, in the resource's own table
const touchesEntries = (resource) => (data) =>
  data.entries.map((entry) => ({
    table: resource.name,
    id: entry.row[resource.idField],
  }));

const rowKinds = {
  edit: {
    verb: "edit",
    undo: (resource, { entries }) => editRows(resource, entries, "from", "to"),
    redo: (resource, { entries }) => editRows(resource, entries, "to", "from"),
  },
  create: {
    verb: "add",
    undo: (resource, { entries }) => removeRows(resource, entries),
    redo: (resource, { entries }) => restoreRows(resource, entries),
  },
  delete: {
    verb: "delete",
    undo: (resource, { entries }) => restoreRows(resource, entries),
    redo: (resource, { entries }) => removeRows(resource, entries),
  },
};

// The kinds of a step's resource: its own, then the row kinds
const kindOf = (step) => {
  const resource = getResource(step.resource);
  return resource.kinds?.[step.kind] ?? rowKinds[step.kind];
};

/** Runs a step in `direction` ("undo" or "redo"); throws when it fails. */
export const runStep = (step, direction) =>
  kindOf(step)[direction](getResource(step.resource), step.data);

/** What a step does, for tooltips and messages: "delete 3 transactions". */
export function describeStep(step) {
  const kind = kindOf(step);
  if (kind.describe) return kind.describe(step.data);
  const { labels } = getResource(step.resource);
  const count = step.data.entries?.length ?? 1;
  const what = count === 1 ? labels.one : `${count} ${labels.many}`;
  return `${kind.verb} ${what}`;
}

/** The rows a step touches: `[{ table, id }]`, with server IDs. */
export const touchedRows = (step) => {
  const resource = getResource(step.resource);
  return (kindOf(step).touches ?? touchesEntries(resource))(step.data);
};
