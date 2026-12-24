// The app's one undo history. A plain module (no React); components read it
// with `useSyncExternalStore(subscribe, getState)`. Pages don't use it
// directly: a grid records steps through `useUndoGrid`, and the top bar's
// buttons and shortcuts call `undo()` and `redo()` (`UndoTopBarButtons`), and
// its list of recent changes `undo(step)` (`RecentChanges`).
//
// A step is data (`{ resource, kind, data }`, see `undoResources.js`) and is
// run through the resource it names, so it works on any page. Rules:
//   - One step runs at a time; a call while one is saving does nothing.
//   - Any step can be undone by itself, unless a later one is linked to it
//     (`areLinked`): then that one has to be undone first. Redo only goes in
//     the reverse order of the undos.
//   - A step that fails (network, server error) stays, for a retry. One the
//     server refuses with a 4xx is dropped when it is the latest, so it isn't in
//     the way of the others; one chosen before that stays.
//   - At most MAX_STEPS steps; a new step empties the redo side.
//   - `dropStale(event)` removes the steps touching a row that another tab
//     changed (an SSE event); `clear()` empties everything (sign-out, or the
//     event stream reconnecting, when events may have been missed).
import {
  areLinked,
  describeStep,
  getResource,
  runStep,
  touchedRows,
} from "./undoResources";

const MAX_STEPS = 50;

let past = [];
let future = [];
let busy = false;
const listeners = new Set();

const labelOf = (steps) => (steps.length > 0 ? describeStep(steps.at(-1)) : "");
const computeState = () => ({
  canUndo: past.length > 0 && !busy,
  canRedo: future.length > 0 && !busy,
  undoLabel: labelOf(past),
  redoLabel: labelOf(future),
});
// useSyncExternalStore needs the same object until something changes
let state = computeState();
const changed = () => {
  state = computeState();
  listeners.forEach((listener) => listener());
};

export const getState = () => state;
export const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Records a step the user just did (after it was saved). */
export function push(step) {
  past = [...past, step].slice(-MAX_STEPS);
  future = [];
  changed();
}

// The latest change that has to be undone before `step`, if there is one
const lockOf = (step) =>
  past.slice(past.indexOf(step) + 1).findLast((later) => areLinked(step, later));

/**
 * The steps that can be undone, newest first: `[{ step, position, lockedBy }]`,
 * `position` counted from the oldest.
 */
export const recentChanges = () =>
  past
    .map((step, position) => ({ step, position, lockedBy: lockOf(step) }))
    .reverse();

export function clear() {
  past = [];
  future = [];
  changed();
}

/** Drops the steps that touch the row of an SSE event `{ table, data }`. */
export function dropStale({ table, data }) {
  const resource = getResource(table);
  if (!resource) return;
  const fresh = (step) =>
    !touchedRows(step).some(
      (row) => row.table === table && row.id === data[resource.idField],
    );
  const before = past.length + future.length;
  past = past.filter(fresh);
  future = future.filter(fresh);
  if (past.length + future.length !== before) changed();
}

async function run(direction, chosen) {
  const undoing = direction === "undo";
  const steps = undoing ? past : future;
  const step = chosen ?? steps.at(-1);
  if (!step || busy) return undefined;
  const label = describeStep(step);
  if (!steps.includes(step))
    return { ok: false, label, message: "it isn't in the history any more" };
  const lockedBy = undoing && lockOf(step);
  if (lockedBy)
    return {
      ok: false,
      label,
      message: `undo ${describeStep(lockedBy)} first`,
    };
  // The step may be gone when it has run: dropStale works meanwhile
  const without = (steps) => steps.filter((other) => other !== step);
  busy = true;
  changed();
  try {
    await runStep(step, direction);
    const stillThere = (undoing ? past : future).includes(step);
    past = without(past);
    future = without(future);
    if (stillThere) {
      if (undoing) future = [...future, step];
      else past = [...past, step];
    }
    return { ok: true, label };
  } catch (error) {
    // Refused by the server (e.g. its envelope was deleted since): trying
    // again won't help. Anything else may work on a retry.
    const refused = error.status >= 400 && error.status < 500;
    const dropped = refused && (undoing ? past : future).at(-1) === step;
    if (dropped) {
      past = without(past);
      future = without(future);
    }
    return { ok: false, label, dropped, message: error.message };
  } finally {
    busy = false;
    changed();
  }
}

/**
 * Undoes or redoes the latest step; `undo(step)` undoes that one. Resolves to
 * `{ ok: true, label }`, `{ ok: false, label, dropped, message }`, or nothing
 * when there was no step or another one was running.
 */
export const undo = (step) => run("undo", step);
export const redo = () => run("redo");
