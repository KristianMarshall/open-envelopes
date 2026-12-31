// Bulk editing for an editable grid on a desktop: cell ranges, the fill handle
// (drag the corner of the selection), Ctrl+D (fill down), Ctrl+R (fill right)
// and paste (Ctrl+V of text from a spreadsheet or from the grid itself).
//
// `useGridBulkEdit(apiRef, history, options)` returns what a page spreads onto
// its grid. A page adopts it in a few lines:
//
//   const bulkEdit = useGridBulkEdit(apiRef, history, {
//     getRowId, isNewRow,
//     onChange: () => revalidator.revalidate(),   // once per fill or paste
//     onMessage: setSnackbar,                     // { children, severity }
//   });
//   <StripedDataGrid {...bulkEdit.gridProps}
//     processRowUpdate={bulkEdit.processRowUpdate(async (newRow, oldRow) => {
//       // save the row; resolve to `oldRow` when nothing changed
//       return savedRow;
//     })} />
//
// and gives its editable columns a `pastedValueParser` (see
// `Components/CustomColumns/pastedValueParsers.js`). The page's own
// `processRowUpdate` no longer records history or refreshes totals: the wrapper
// does, once per edit, or once for a whole fill or paste.
//
// How it behaves:
// - Desktop only: on a touch device or a screen narrower than the `md`
//   breakpoint `gridProps` is empty, and the grid works as it always did.
// - One fill, Ctrl+D or paste is one undo step (`history.recordSaveMany`) and
//   one `onChange`, however many rows it touched. Rows whose value doesn't
//   change aren't saved. The saves go out one request per row, in parallel.
// - Nothing is silent: values the column parsers reject, rows that couldn't be
//   saved and pasted rows that don't fit on the page are summed up in one
//   `onMessage` call.
// - Only the rows of the current page take part (the grid's own limit; with
//   `autoPageSize` the page is as tall as the window).
// - Rows that are being edited or haven't been saved yet are skipped with a
//   message, not saved half-way.
// - A row pinned to the top (Transactions' just added and pending ones) isn't
//   on the page: the grid would drop a paste onto it, so it is refused with a
//   message.
// - Checked rows (`checkboxSelection`, used for bulk delete) are not a paste
//   target: a paste of several values with rows checked and no cell range is
//   refused with a message (the grid would give them to the checked rows in an
//   arbitrary order). Fill, Ctrl+D and a paste onto a cell range don't care
//   about checked rows. Delete and Backspace keep their meaning: the grid
//   starts editing the focused cell with an empty value (it doesn't clear a
//   range), and with rows checked `DeleteSelectedButton` asks to delete them.
import { useEffect, useMemo, useRef } from "react";
import { useMediaQuery } from "@mui/material";
import usePageMediaQuery from "../Hooks/usePageMediaQuery";
import {
  gridFocusCellSelector,
  gridPaginatedVisibleSortedGridRowIdsSelector,
  gridRowSelectionCountSelector,
} from "#mui-x/dataGrid";
import { setPasteRejectionReporter } from "../utils/pasteRejections";
import { countLimit } from "../utils/countLimit";
import { LIMITS } from "../utils/limits";

const plural = (count, one, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

const countsText = (counts) =>
  [...counts].map(([text, count]) => `${text} (${count})`).join(", ");

const bump = (counts, key) => counts.set(key, (counts.get(key) ?? 0) + 1);

/**
 * True on a device with a mouse or trackpad and a desktop-width screen, where
 * range selection and the fill handle can be used.
 */
export function useBulkEditAvailable() {
  const finePointer = useMediaQuery("(pointer: fine)");
  const wide = usePageMediaQuery("up", "md");
  return finePointer && wide;
}

/**
 * Options:
 * - `getRowId(row)`, `isNewRow(row)`: as given to `useUndoGrid`
 * - `onChange()`: one or more rows reached the server (refresh dependent data)
 * - `onMessage({ children, severity })`: shows a message (a snackbar)
 */
export function useGridBulkEdit(apiRef, history, options) {
  const enabled = useBulkEditAvailable();

  // Read when an event happens, so the options may be an inline object
  const optionsRef = useRef(options);
  const historyRef = useRef(history);
  useEffect(() => {
    optionsRef.current = options;
    historyRef.current = history;
  });

  // `running` counts the fills and pastes in flight (their saves overlap);
  // `fresh` is true during the synchronous start of one, when the grid calls
  // `processRowUpdate` for every target row
  const stateRef = useRef({
    running: 0,
    fresh: false,
    rejected: new Map(),
    failed: new Map(),
    pageLimit: null,
  });

  return useMemo(() => {
    const state = stateRef.current;

    const report = () => {
      const { rejected, failed, pageLimit } = state;
      const parts = [];
      if (rejected.size > 0) {
        const total = [...rejected.values()].reduce((a, b) => a + b, 0);
        parts.push(
          `${plural(total, "value")} didn't apply: ${countsText(rejected)}.`,
        );
      }
      if (failed.size > 0) {
        const total = [...failed.values()].reduce((a, b) => a + b, 0);
        parts.push(
          `${plural(total, "row")} not saved: ${countsText(failed)}.`,
        );
      }
      if (pageLimit) {
        countLimit(LIMITS.pasteTooLong);
        parts.push(
          `Only ${pageLimit.fit} of ${plural(pageLimit.pasted, "pasted row")} fit on this page; the rest were skipped.`,
        );
      }
      rejected.clear();
      failed.clear();
      state.pageLimit = null;
      if (parts.length > 0)
        optionsRef.current.onMessage?.({
          children: parts.join(" "),
          severity: "warning",
        });
    };

    const getPageLimit = (data) => {
      // A column of values pasted onto one cell runs down the page from there
      if (data.length < 2) return null;
      const api = apiRef.current;
      if (api.getSelectedCellsAsArray().length > 1) return null;
      const focused = gridFocusCellSelector(apiRef);
      if (!focused) return null;
      const index = api.getRowIndexRelativeToVisibleRows(focused.id);
      const pageRows = gridPaginatedVisibleSortedGridRowIdsSelector(apiRef);
      const fit = pageRows.length - index;
      return index >= 0 && data.length > fit
        ? { fit, pasted: data.length }
        : null;
    };

    return {
      enabled,

      // Spread onto the grid; empty where bulk editing is off
      gridProps: enabled
        ? {
            cellSelection: true,
            cellSelectionFillHandle: true,
            onBeforeClipboardPasteStart: ({ data }) => {
              const focused = gridFocusCellSelector(apiRef);
              if (
                focused &&
                apiRef.current.getRowNode(focused.id)?.type === "pinnedRow"
              ) {
                optionsRef.current.onMessage?.({
                  children:
                    "A row held at the top of the table doesn't take a paste. Edit it, or put it back in its place first.",
                  severity: "warning",
                });
                throw new Error("Paste cancelled: the row is pinned");
              }
              const isSingleValue = data.length === 1 && data[0].length === 1;
              if (
                !isSingleValue &&
                gridRowSelectionCountSelector(apiRef) > 0 &&
                apiRef.current.getSelectedCellsAsArray().length <= 1
              ) {
                optionsRef.current.onMessage?.({
                  children:
                    "Rows are checked, so the paste was cancelled. Uncheck them, or select the cells to paste into.",
                  severity: "warning",
                });
                throw new Error("Paste cancelled: rows are checked");
              }
            },
            onClipboardPasteStart: ({ data }) => {
              if (state.running === 0) {
                state.rejected.clear();
                state.failed.clear();
                state.pageLimit = null;
                setPasteRejectionReporter((column, reason) =>
                  bump(state.rejected, `${column} ${reason}`),
                );
              }
              state.running += 1;
              state.pageLimit ??= getPageLimit(data);
              // The grid calls processRowUpdate for all target rows in this
              // same tick
              state.fresh = true;
              setTimeout(() => {
                state.fresh = false;
              }, 0);
            },
            onClipboardPasteEnd: ({ oldRows, newRows }) => {
              const saved = [...newRows].filter(
                ([id, row]) => row !== oldRows.get(id),
              );
              if (saved.length > 0) {
                // The grid applies these itself after a short delay; do it now
                // so the history step is recorded against the final rows
                apiRef.current.updateRows(saved.map(([, row]) => row));
                historyRef.current.recordSaveMany(
                  saved.map(([id, row]) => [row, oldRows.get(id)]),
                );
                optionsRef.current.onChange?.();
              }
              state.running -= 1;
              if (state.running === 0) {
                setPasteRejectionReporter(null);
                report();
              }
            },
            onProcessRowUpdateError: (error) => {
              if (state.running > 0) bump(state.failed, error.message);
              else
                optionsRef.current.onMessage?.({
                  children: error.message,
                  severity: "error",
                });
            },
          }
        : {},

      /**
       * Wraps a page's `processRowUpdate`: `save(newRow, oldRow)` persists the
       * row and resolves to the saved row, or to `oldRow` when nothing changed.
       * A single edit is recorded as one history step and calls `onChange`;
       * rows of a fill or paste are collected by `onClipboardPasteEnd`
       * instead, and skipped when they are being edited or not saved yet.
       */
      processRowUpdate: (save) => async (newRow, oldRow, details) => {
        // Before the first await: is this call part of a fill or paste?
        const inBulk = state.fresh;
        const { getRowId, isNewRow, onChange } = optionsRef.current;
        if (inBulk) {
          if (isNewRow?.(oldRow)) throw new Error("it is a new row that isn't saved yet");
          if (apiRef.current.getRowMode(getRowId(oldRow)) === "edit")
            throw new Error("it is being edited");
        }
        const savedRow = await save(newRow, oldRow, details);
        if (!inBulk && savedRow !== oldRow) {
          onChange?.();
          historyRef.current.recordSave(savedRow, oldRow);
        }
        return savedRow;
      },
    };
  }, [apiRef, enabled]);
}
