// Click-to-reference for Budget Config's formula editors, as in a spreadsheet:
// while the caret of a formula editor (the floating cell editor or the formula
// bar) sits where a value can go (after `=`, an operator, `(` or `,`), a click
// on a cell types that cell's reference instead of leaving the editor. MUI's
// grid has no such thing (only its computed-columns panel inserts on click), so
// this works on the editor's own `contenteditable`: it keeps the focus (the
// mouse-down's default is cancelled) and types the text with
// `execCommand("insertText")`, which MUI's editor sees as typing, the way it
// handles a paste itself. The mouse-up and click that follow are swallowed
// too: MUI answers them by moving the focus to the cell, which would end the
// edit.
import {
  gridFilteredSortedRowIdsSelector,
  gridVisibleColumnFieldsSelector,
} from "#mui-x/dataGrid";

// What the text before the caret may end with for a reference to fit there
const VALUE_EXPECTED = /(^=|[-+*/^(,&<>=]\s*)$/;
// The grid's own row-number column (A1 notation) has no letter
const ROW_NUMBER_FIELD = "__formula_row_number__";

/** The formula editor that has the focus, if any. */
export function focusedFormulaEditor() {
  const element = document.activeElement;
  return element?.isContentEditable && element.closest("main") ? element : null;
}

// The text before the caret of a collapsed selection in `editor`, else null
function textBeforeCaret(editor) {
  const selection = window.getSelection();
  if (!selection?.rangeCount || !selection.isCollapsed) return null;
  if (!editor.contains(selection.anchorNode)) return null;
  const range = document.createRange();
  range.selectNodeContents(editor);
  range.setEnd(selection.anchorNode, selection.anchorOffset);
  return range.toString();
}

// Stops the mouse-up and click that finish a mouse-down already used, before
// anything else sees them (on `window`, in the capture phase)
function swallowRestOfClick() {
  const stop = (event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  const remove = () => {
    window.removeEventListener("mouseup", stop, true);
    window.removeEventListener("click", onClick, true);
  };
  const onClick = (event) => {
    stop(event);
    remove();
  };
  window.addEventListener("mouseup", stop, { capture: true, once: true });
  window.addEventListener("click", onClick, true);
  // A press that never becomes a click (dragged away) leaves nothing behind
  setTimeout(remove, 1000);
}

/**
 * Types `text` at the caret of the focused formula editor and says whether it
 * did: only where a value is expected (see above).
 */
export function insertIntoFormulaEditor(text) {
  const editor = focusedFormulaEditor();
  if (!editor) return false;
  const before = textBeforeCaret(editor);
  // The cell editor also edits plain numbers ("12+" is no formula)
  if (before === null || !before.startsWith("=") || !VALUE_EXPECTED.test(before))
    return false;
  const inserted = document.execCommand("insertText", false, text);
  if (inserted) swallowRestOfClick();
  return inserted;
}

/**
 * A `mousedown` handler for something outside the grid that stands for a value
 * (the sidebar's pay): while a formula editor expects one it types `text` and
 * the editor keeps its focus; otherwise the click does what it always did.
 */
export const insertOnMouseDown = (text) => (event) => {
  if (insertIntoFormulaEditor(text)) event.preventDefault();
};

// 1 -> A, 2 -> B, ... 27 -> AA
function columnLetters(position) {
  let letters = "";
  for (let n = position; n > 0; n = Math.floor((n - 1) / 26))
    letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  return letters;
}

/**
 * The A1 address of a cell as the grid shows it (column letter from the
 * visible columns, row number from the sorted and filtered rows), which is
 * what the editor takes and stores as a reference by row ID.
 */
export function cellAddress(apiRef, id, field) {
  const fields = gridVisibleColumnFieldsSelector(apiRef).filter(
    (name) => name !== ROW_NUMBER_FIELD,
  );
  const rowIds = gridFilteredSortedRowIdsSelector(apiRef);
  const column = fields.indexOf(field) + 1;
  const row = rowIds.findIndex((rowId) => String(rowId) === String(id)) + 1;
  return column > 0 && row > 0 ? `${columnLetters(column)}${row}` : undefined;
}

/**
 * The `onMouseDownCapture` of a wrapper around the grid. A mouse-down on a
 * cell while a formula editor expects a value types the cell's reference (its
 * Budget, or its Monthly when that cell was clicked; any other cell stands for
 * the Budget) and keeps the editor's focus.
 */
export function insertCellReference(
  event,
  apiRef,
  { budgetField, monthlyField },
) {
  const cell = event.target.closest?.('[role="gridcell"]');
  const rowElement = cell?.closest("[data-id]");
  if (!cell || !rowElement) return;
  const row = apiRef.current.getRow(rowElement.dataset.id);
  if (!row || row.header) return;
  const field =
    cell.dataset.field === monthlyField ? monthlyField : budgetField;
  const address = cellAddress(apiRef, rowElement.dataset.id, field);
  if (address && insertIntoFormulaEditor(address)) {
    event.preventDefault();
    event.stopPropagation();
  }
}
