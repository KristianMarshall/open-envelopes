// Undo and redo for editable grids (Data Grid Premium's history feature).
//
// A grid opts in with `useGridRowHistory(apiRef, options)` and passes the
// result's `historyEventHandlers` to the grid. The page then tells the history
// what the user did, once it has been saved:
//   - history.recordSave(savedRow, originalRow) from `processRowUpdate`
//     (an edit, or the first save of a new row)
//   - history.recordDelete(row) just before it removes a saved row
//   - history.recordAdd(rows) after several saved rows were added to the grid
//     at once (e.g. "Got Paid"): one step, undone and redone as a whole
//   - history.recordDeleteMany(rows) just before several saved rows are removed
//     together (bulk delete): one step. Undo restores every row with its ID and
//     position (all or nothing); redo deletes them again, through the options'
//     `removeMany(rows)` (one request) when given, else `remove` per row.
//     Unsaved new rows in `rows` are skipped, as `recordDelete` does
//   - history.recordSaveMany(pairs) after several saved rows were edited at
//     once (a fill or a paste: see `useGridBulkEdit`); `pairs` is
//     `[[savedRow, originalRow], ...]`. One step: undo puts every row back,
//     redo applies the edits again (all or nothing: a failure part-way puts
//     the finished rows back)
// Undoing or redoing a step saves it through the options' `save`, `restore`
// and `remove`, so the server follows the grid. See "Undo and redo" in AGENTS.md.
//
// Steps are recorded on our own events (below), not on MUI's `rowEditStop`.
// That one fires before the save, even when the save then fails or changes
// nothing, and the grid's row only catches up when the save lands. MUI
// validates the top steps on rowsSet, columnsChange, ... events and clears the
// whole history when one doesn't match the grid, so a step recorded that early
// is judged stale if any such event (a loader refresh re-creating `columns`,
// say) fires while its save is still in flight. Recording after the save means
// the grid already holds the step's result.
import { useEffect, useRef, useState } from "react";
import {
  useGridSelector,
  gridHistoryCanUndoSelector,
  gridHistoryCanRedoSelector,
  gridHistoryEnabledSelector,
} from "@mui/x-data-grid-premium";
import { DateTime } from "luxon";

// The shortcuts the grid itself treats as undo and redo
const isUndoShortcut = (event) =>
  (event.ctrlKey || event.metaKey) &&
  !event.altKey &&
  !event.shiftKey &&
  event.key.toLowerCase() === "z";
const isRedoShortcut = (event) =>
  (event.ctrlKey || event.metaKey) &&
  !event.altKey &&
  ((event.key.toLowerCase() === "z" && event.shiftKey) ||
    (event.key.toLowerCase() === "y" && !event.shiftKey));

const EDITED = "historyRowEdited";
const CREATED = "historyRowCreated";
const DELETED = "historyRowDeleted";
const BATCH_CREATED = "historyRowsCreated";
const BATCH_DELETED = "historyRowsDeleted";
const BATCH_EDITED = "historyRowsEdited";

/**
 * Values are compared as a person would: a Luxon date and its ISO date string
 * are the same value (a grid row holds either, depending on whether it was
 * edited since it was loaded).
 */
const comparable = (value) =>
  DateTime.isDateTime(value) ? value.toISODate() : value;
const sameValue = (a, b) =>
  JSON.stringify(comparable(a)) === JSON.stringify(comparable(b));

// MUI keeps `{ stack, currentPosition, enabled }` in `state.history`. A failed
// step has to put `currentPosition` back and MUI exports no setter for it.
const getPosition = (apiRef) => apiRef.current.state.history.currentPosition;
const setPosition = (apiRef, currentPosition) =>
  apiRef.current.setState((state) => ({
    ...state,
    history: { ...state.history, currentPosition },
  }));

function createRowHistory(getOptions) {
  const getApiRef = () => getOptions().apiRef;
  const rowExists = (id) => Boolean(getApiRef().current.getRow(id));
  const indexOf = (id) => getApiRef().current.getAllRowIds().indexOf(id);
  const publish = (event, data) =>
    getApiRef().current.publishEvent(event, data);
  let running = null;

  /**
   * Wraps one undo or redo for MUI, which moves its position when the handler
   * returns:
   * - A second click or shortcut while a step is saving waits for it and does
   *   nothing, so one step is never applied twice.
   * - A step that fails must not throw (MUI would stay "in progress" and stop
   *   recording). It reports the error, leaves grid and server as they were
   *   and puts the position back, so the step can be retried. `unsynced`
   *   keeps MUI's validation, which runs right after the handler, from
   *   dropping the step meanwhile.
   */
  const step = (action) => async (data) => {
    if (running) {
      await running;
      return;
    }
    const before = getPosition(getApiRef());
    running = (async () => {
      try {
        await action(data);
        getOptions().onChange?.();
      } catch (error) {
        data.unsynced = true;
        setTimeout(() => {
          setPosition(getApiRef(), before);
          data.unsynced = false;
        }, 0);
        getOptions().onError?.(error);
      }
    })();
    try {
      await running;
    } finally {
      running = null;
    }
  };

  // An edit stores only the fields it changed, and only those are validated
  // and written back, so undoing never overwrites a field that something else
  // (another session, via SSE) changed since.
  const valuesOf = (data, side) =>
    Object.fromEntries(
      Object.entries(data.changes).map(([field, change]) => [
        field,
        change[side],
      ]),
    );

  const applyValues = async (data, side, focus = true) => {
    const apiRef = getApiRef();
    const row = { ...apiRef.current.getRow(data.id), ...valuesOf(data, side) };
    await getOptions().save(row);
    apiRef.current.updateRows([{ _action: "replace", row }]);
    if (!focus) return;
    requestAnimationFrame(() => {
      const rowIndex = apiRef.current.getRowIndexRelativeToVisibleRows(data.id);
      if (!(rowIndex >= 0)) return;
      apiRef.current.setCellFocus(data.id, Object.keys(data.changes)[0]);
      apiRef.current.scrollToIndexes({ rowIndex, colIndex: 0 });
    });
  };

  // A step is stale when its row is gone or a field it changed no longer has
  // the value the step left there. The row doesn't have to be on the current
  // page: the step saves through the API, so the page size (autoPageSize
  // follows the window) is irrelevant.
  const editHandler = {
    store: (data) => data,
    validate: (data, direction) => {
      if (data.unsynced) return true;
      const row = getApiRef().current.getRow(data.id);
      if (!row) return false;
      const expected = valuesOf(data, direction === "undo" ? "to" : "from");
      return Object.entries(expected).every(([field, value]) =>
        sameValue(row[field], value),
      );
    },
    undo: step((data) => applyValues(data, "from")),
    redo: step((data) => applyValues(data, "to")),
  };

  // A created or deleted row. `existsAfter` is whether the row is there once
  // the step is done: true for a creation, false for a deletion.
  const removeRow = async (data) => {
    await getOptions().remove(data.row);
    getApiRef().current.updateRows([{ ...data.row, _action: "delete" }]);
  };
  const restoreRow = async (data) => {
    const apiRef = getApiRef();
    await getOptions().restore(data.row);
    apiRef.current.updateRows([data.row]);
    await apiRef.current.setRowIndex(data.id, data.index);
  };
  const existenceHandler = (existsAfter) => ({
    store: (data) => data,
    validate: (data, direction) =>
      data.unsynced ||
      rowExists(data.id) ===
        (direction === "undo" ? existsAfter : !existsAfter),
    undo: step(existsAfter ? removeRow : restoreRow),
    redo: step(existsAfter ? restoreRow : removeRow),
  });

  // Several rows created together: undo deletes them all, redo re-creates them
  // all. If one fails the ones already done are put back, so the step stays
  // all-or-nothing as far as the grid and the server are concerned.
  const batchEach = async (rows, apply, revert) => {
    const done = [];
    try {
      for (const entry of rows) {
        await apply(entry);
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
  };
  const batchHandler = {
    store: (data) => data,
    validate: (data, direction) =>
      data.unsynced ||
      data.rows.every(
        (entry) => rowExists(entry.id) === (direction === "undo"),
      ),
    undo: step((data) =>
      batchEach(data.rows, (entry) => removeRow(entry), restoreRow),
    ),
    redo: step((data) =>
      batchEach(data.rows, restoreRow, (entry) => removeRow(entry)),
    ),
  };

  // Several rows deleted together: the mirror of the batch above. Undo
  // restores them in their original order (so each lands at its own index);
  // redo deletes them again, in one request when the page offers `removeMany`.
  const removeRows = async (rows) => {
    const { removeMany } = getOptions();
    if (!removeMany) {
      await batchEach(rows, (entry) => removeRow(entry), restoreRow);
      return;
    }
    await removeMany(rows.map((entry) => entry.row));
    getApiRef().current.updateRows(
      rows.map((entry) => ({ ...entry.row, _action: "delete" })),
    );
  };
  const batchDeletedHandler = {
    store: (data) => data,
    validate: (data, direction) =>
      data.unsynced ||
      data.rows.every(
        (entry) => rowExists(entry.id) === (direction === "redo"),
      ),
    undo: step((data) =>
      batchEach(data.rows, restoreRow, (entry) => removeRow(entry)),
    ),
    redo: step((data) => removeRows(data.rows)),
  };

  // Several rows edited together (a fill or a paste): one step. Each row is
  // validated like a single edit (a row changed elsewhere since invalidates the
  // step); undo and redo apply the rows one after another, a failure part-way
  // puts the finished ones back. Only the first row takes the focus.
  const batchEditHandler = {
    store: (data) => data,
    validate: (data, direction) =>
      data.unsynced ||
      data.edits.every((edit) => editHandler.validate(edit, direction)),
    undo: step((data) =>
      batchEach(
        data.edits,
        (edit) => applyValues(edit, "from", edit === data.edits[0]),
        (edit) => applyValues(edit, "to", false),
      ),
    ),
    redo: step((data) =>
      batchEach(
        data.edits,
        (edit) => applyValues(edit, "to", edit === data.edits[0]),
        (edit) => applyValues(edit, "from", false),
      ),
    ),
  };

  // The fields of a row that differ between its saved and original versions
  const changesOf = (savedRow, originalRow) => {
    const { ignoreFields = [] } = getOptions();
    const changes = {};
    for (const field of Object.keys(savedRow)) {
      if (ignoreFields.includes(field)) continue;
      if (!sameValue(originalRow[field], savedRow[field])) {
        changes[field] = { from: originalRow[field], to: savedRow[field] };
      }
    }
    return changes;
  };

  return {
    historyEventHandlers: {
      [BATCH_CREATED]: batchHandler,
      [BATCH_DELETED]: batchDeletedHandler,
      [BATCH_EDITED]: batchEditHandler,
      [EDITED]: editHandler,
      [CREATED]: existenceHandler(true),
      [DELETED]: existenceHandler(false),
    },
    recordSave: (savedRow, originalRow) => {
      const { isNewRow, getRowId } = getOptions();
      const id = getRowId(savedRow);
      if (isNewRow?.(originalRow)) {
        publish(CREATED, { id, index: indexOf(id), row: { ...savedRow } });
        return;
      }
      const changes = changesOf(savedRow, originalRow);
      if (Object.keys(changes).length > 0) publish(EDITED, { id, changes });
    },
    recordSaveMany: (pairs) => {
      const getRowId = getOptions().getRowId;
      const edits = pairs
        .map(([savedRow, originalRow]) => ({
          id: getRowId(savedRow),
          changes: changesOf(savedRow, originalRow),
        }))
        .filter((edit) => Object.keys(edit.changes).length > 0);
      if (edits.length > 0) publish(BATCH_EDITED, { edits });
    },
    recordAdd: (rows) => {
      if (rows.length === 0) return;
      const getRowId = getOptions().getRowId;
      publish(BATCH_CREATED, {
        rows: rows.map((row) => {
          const id = getRowId(row);
          return { id, index: indexOf(id), row: { ...row } };
        }),
      });
    },
    recordDeleteMany: (rows) => {
      const { isNewRow, getRowId } = getOptions();
      const entries = rows
        .filter((row) => !isNewRow?.(row))
        .map((row) => {
          const id = getRowId(row);
          return { id, index: indexOf(id), row: { ...row } };
        })
        .sort((a, b) => a.index - b.index);
      if (entries.length > 0) publish(BATCH_DELETED, { rows: entries });
    },
    recordDelete: (row) => {
      if (getOptions().isNewRow?.(row)) return;
      const id = getOptions().getRowId(row);
      publish(DELETED, { id, index: indexOf(id), row: { ...row } });
    },
  };
}

/**
 * Builds a grid's undo/redo history. `options` is read when an event happens,
 * so it can be an inline object:
 * - `getRowId(row)`: the grid's row id (what the grid's `getRowId` returns)
 * - `isNewRow(row)`: whether the row was never saved (omit for grids without)
 * - `ignoreFields`: row fields that aren't data and are never undone
 * - `save(row)`: persist an updated row
 * - `restore(row)`: re-create a deleted row, with its original ID
 * - `remove(row)`: delete a saved row
 * - `removeMany(rows)`: optional; delete several saved rows in one request
 *   (redo of `recordDeleteMany`), all or nothing
 * - `onChange()`: a step reached the server (e.g. refresh totals)
 * - `onError(error)`: a step failed to save; nothing was changed
 */
export function useGridRowHistory(apiRef, options) {
  const latestRef = useRef({ ...options, apiRef });
  useEffect(() => {
    latestRef.current = { ...options, apiRef };
  });
  // The history only reads the ref when a grid event happens, never in render
  // eslint-disable-next-line react-hooks/refs -- the ref is read lazily, in event handlers
  const [history] = useState(() => createRowHistory(() => latestRef.current));

  // The grid undoes on Ctrl+Z anywhere inside it, text fields of a row being
  // edited included, and cancels the browser's own undo of the typing. Keep
  // the shortcut for the field: this capture listener stops the event before
  // it bubbles up to the grid's, and leaves the browser's default action alone.
  useEffect(() => {
    const gridElement = apiRef.current.rootElementRef.current;
    if (!gridElement) return undefined;
    const keepInField = (event) => {
      const inField = event.target.closest?.(
        "input, textarea, [contenteditable]",
      );
      if (inField && (isUndoShortcut(event) || isRedoShortcut(event)))
        event.stopPropagation();
    };
    gridElement.addEventListener("keydown", keepInField, true);
    return () => gridElement.removeEventListener("keydown", keepInField, true);
  }, [apiRef]);

  return history;
}

/** `{ enabled, canUndo, canRedo }` of the grid behind `apiRef`. */
export function useGridHistoryState(apiRef) {
  return {
    enabled: useGridSelector(apiRef, gridHistoryEnabledSelector),
    canUndo: useGridSelector(apiRef, gridHistoryCanUndoSelector),
    canRedo: useGridSelector(apiRef, gridHistoryCanRedoSelector),
  };
}
