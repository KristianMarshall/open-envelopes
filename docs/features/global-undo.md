# Global undo and redo

**Status: shipped** (2.16.0 and 2.17.0). Not built: the conflict check (409), see the end of this file and `docs/status.md`.

Plan, 2026-11-14. Phases 1-4 built the same day (see "Undo and redo" in
`AGENTS.md` for how to use it and what is covered). As built, the row
kinds are three (`edit`, `create`, `delete`, each with one or more rows)
instead of six. The `kinds` option came with phase 4 (split, and an envelope
delete that moved its balance); see "Undo and redo" in `AGENTS.md`.

## Goal

- One undo history for the whole app, kept while moving between pages.
- Undo and Redo buttons in the top bar; Ctrl+Z, Ctrl+Shift+Z and Ctrl+Y work
  anywhere (except inside a text field, where they stay the browser's own).
- Adding undo to a new page or action takes a few lines and no knowledge of
  how the history works inside.

## Why the current system can't simply be moved

Today each grid uses Data Grid Premium's history (`src/MuiX/gridHistory.js`).
That history:

- lives in the grid's state, so it is gone when the page is left;
- runs its steps through the page's `apiRef` and the page's own `save`,
  `restore` and `remove` closures, which don't exist on another page;
- checks a step against the rows the grid holds, and clears the *whole*
  history when one step doesn't match (after `rowsSet`, `columnsChange`,
  paging, ...). Much of `gridHistory.js` works around that;
- can't hold anything that isn't a grid row (Dashboard dialogs, Net Worth
  settings, split).

So the global history has to live outside the grids. What carries over is
our own logic in `gridHistory.js`: steps store only the changed fields,
batches are all or nothing, a failed step stays for a retry, one step runs
at a time. That part is ported, not rewritten.

## Libraries

| Library | How it works | Fit |
| --- | --- | --- |
| `zundo` (zustand), `redux-undo`, `use-undo` | Keep past copies of client state and swap them back | No. Our data is on the server; an undo is an API call that can fail, not a state swap. They'd also bring a state library the app doesn't use. |
| `undo-manager` 1.1.1 (last release 2023) | Command stack: `add({ undo, redo })` | Closest, but it is about 100 synchronous lines. It has no async steps, no queue, no failure handling, no way to drop stale steps. We would wrap all of it. |
| Yjs `UndoManager`, Replicache, TinyBase | Undo as part of a local-first sync engine | No. Would mean replacing the API and SSE layer. |
| MUI X history | Per grid | No, see above. |

**Recommendation: in house.** The stack itself is about 150 lines; what
makes undo hard here (saving through the API, failures, other sessions'
changes) is app-specific and no library covers it. It is a pure module, so
it gets fast unit tests.

## Design

Three pieces, in `eb-frontend/src/Undo/`.

### 1. The stack (`undoStack.js`)

A plain module, no React, read by components through
`useSyncExternalStore`.

- A step is **data**, not functions:
  `{ resource, kind, data, label }`, e.g.
  `{ resource: "transaction", kind: "edit", data: { id, changes }, label: "Edit transaction" }`.
  The functions that run it are looked up from the resource (below). Steps
  as data are easy to test, to inspect, and could later be kept across a
  reload.
- `push(step)`, `undo()`, `redo()`, `clear()`, `getState()` →
  `{ canUndo, canRedo, undoLabel, redoLabel, busy }`.
- One step runs at a time; a click or shortcut while one is saving does
  nothing.
- A step that fails with a network error stays, for a retry. One the server
  refuses (4xx, e.g. the row's account was deleted since) is dropped with a
  message, since it can never succeed.
- Limit of 50 steps. Per tab, in memory; cleared on sign-out and reload, as
  today.

### 2. Resources (`resources/*.js`)

One small file per table, registered when the app starts (not in the page
module: pages are lazy-loaded, and a step must run when its page isn't):

```js
defineUndoResource("transaction", {
  idField: "transactionID",
  ignoreFields: ["newRow", "gridRowID", "id"],
  save: saveTransactionRow,        // PATCH
  restore: restoreTransaction,     // POST with the old ID
  remove: removeTransaction,       // DELETE
  removeMany: removeTransactions,  // optional
  labels: { one: "transaction", many: "transactions" },
});
```

Every resource gets the standard row kinds for free: `edit`, `create`,
`delete`, `editMany`, `createMany`, `deleteMany` (today's six handlers).
The API functions move out of the page files (`Transactions.jsx`,
`CatTransfer.jsx`, ...) into these files; they are already module-level
functions, so it is a move.

An action that isn't a row change adds its own kind to a resource:

```js
kinds: {
  split: { undo: async (data) => ..., redo: async (data) => ..., touches: (data) => [...ids] },
}
```

That is the extension point for split, "delete envelope and move its
balance" (delete + transfer as one step), Net Worth settings, and anything
later.

### 3. Showing the result on the page

The tab that makes a change doesn't get its own SSE event, so after a step
the open page has to be updated locally:

- A page with a grid calls `useUndoGrid("transaction", apiRef, { getRowId, isNewRow })`.
  It registers the grid as the place to show `transaction` changes while
  mounted (update, re-insert at the old position, remove, focus the cell)
  and returns the same recorders as today: `recordSave`, `recordDelete`,
  `recordAdd`, `recordSaveMany`, `recordDeleteMany`. Pages keep their calls;
  `gridBulkEdit.js`, `deleteGridRows.js` and the edit dialogs need no change
  beyond the import.
- If the page isn't open, nothing needs updating: grid rows are fetched
  again when a page is opened.
- After every step the provider calls `revalidator.revalidate()` once, which
  refreshes the sidebar balances and loader-driven pages (Dashboard). Pages
  no longer pass `onChange`/`onError`.
- A page without a grid records with `recordUndo({ resource, kind, data })`
  directly.

### Other sessions' changes (stale steps)

Today a step is checked against the grid's rows. Globally the rows may not
be loaded, so the stack watches the SSE stream instead (`MainLayout` already
receives every event on every page): an event from another tab for
`(table, id)` drops every step that touches that row. Only those steps, not
the whole history. When the stream reconnects after a drop, events may have
been missed, so the stack is cleared.

Possible hardening later, if this proves too loose: PATCH sends the values
the step expects and the backend answers 409 when they differ.

### Top bar and keyboard

- `UndoRedoButtons` moves to the top bar in `MainLayout` (two icon buttons;
  tooltips "Undo edit transaction" from the step's label). Grid toolbars
  lose theirs.
- One `keydown` listener on `window`. Ignored inside `input`, `textarea` and
  `contenteditable`, and while a modal dialog is open.
- Grids get `historyStackSize={0}` in `StripedDataGrid`, which turns MUI's
  history and its own Ctrl+Z off (this also removes the unused default undo
  buttons on the Dashboard grid's toolbar).
- After every undo or redo a snackbar says what happened and how many rows
  ("Undid: delete 3 transactions", "Redid: edit transaction"), since the row
  may be on another page. The page doesn't change.
- Signing out (the signed-out handler in `MainLayout`) clears the stack.

## Phases and effort

Each phase is its own commit and leaves the app working.

| # | Phase | Effort |
| --- | --- | --- |
| 1 | Stack, resource registry, row kinds (ported from `gridHistory.js`), unit tests. Top bar buttons and shortcut, hidden while no resource is registered. | 1 day |
| 2 | Transactions as the pilot: resource file, `useUndoGrid`, toolbar buttons removed, e2e tests (undo from another page, Ctrl+Z outside the grid, stale step dropped by another session). | 1 day |
| 3 | Envelope Transfer (incl. Got Paid), Net Worth, Accounts, Vendors, Budget Config. Delete the MUI history code; `historyStackSize={0}`. Re-record baselines (every toolbar and the top bar change). Update `AGENTS.md`. | 1 to 1.5 days |
| 4 | New coverage, one small commit each: Dashboard (budget edit, add envelope, Move money here), split, envelope delete with moved balance, Net Worth settings, Budget Config group rows. | about 0.5 day each |

Phases 1 to 3 give the same coverage as today, globally: 3 to 3.5 days.
Phase 4 is optional and can be picked from.

Between phases 2 and 3 both systems exist: Transactions is in the top bar,
the other grids keep their toolbar buttons. If that mix shouldn't reach
`dev`, do 2 and 3 on one branch.

## Decided (2026-11-14)

1. **Undoing something from another page stays on the current page** (the
   user may be watching the change's effect there). The snackbar is a must:
   it says what was undone or redone and how many rows ("Undid: delete 3
   transactions"). No "View" link.
2. **The history is not kept across a reload**, for now. Keep it in mind:
   it becomes safe with the conflict check below.
3. **Both buttons go in the top bar on every screen size**; there is room
   since the title got smaller.
4. **Signing out (or the session expiring) clears the history.**

### Later: the conflict check (409)

Not part of this work. Today a stale step is caught in the browser (an SSE
event for its row drops it). That misses changes the tab never heard about:
after a reload, or while the event stream was down. The check moves it to
the server: an undo's PATCH also sends the values the step expects the row
to have now (`expect: { amount: 12.5 }`), the backend compares them with the
database and answers **409 Conflict** instead of saving when they differ.
The step is then dropped with "Changed elsewhere, can't undo". With it, the
history could safely be kept in `sessionStorage` across reloads.
