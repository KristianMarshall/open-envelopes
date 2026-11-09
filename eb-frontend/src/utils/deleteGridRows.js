/**
 * Bulk delete for an editable grid with undo (`useGridRowHistory`), e.g. the
 * `onDelete` of `DeleteSelectedButton`. The saved rows are deleted in one
 * request and recorded as one history step; unsaved new rows are just dropped
 * from the grid. A row being edited leaves edit mode first, without saving.
 * Throws, and removes nothing, when the request fails.
 *
 * - `getRowId(row)`, `isNewRow(row)`: as given to `useGridRowHistory`
 * - `removeMany(rows)`: async; deletes saved rows on the server, all or nothing
 * - `onChange()`: runs once after saved rows were deleted (e.g. refresh totals)
 */
export default async function deleteGridRows(
  rows,
  { apiRef, history, getRowId, isNewRow, removeMany, onChange },
) {
  const saved = rows.filter((row) => !isNewRow(row));
  if (saved.length > 0) await removeMany(saved);
  history.recordDeleteMany(saved);
  for (const row of rows) {
    const id = getRowId(row);
    if (apiRef.current.getRowMode(id) === "edit")
      apiRef.current.stopRowEditMode({ id, ignoreModifications: true });
  }
  apiRef.current.updateRows(rows.map((row) => ({ ...row, _action: "delete" })));
  if (saved.length > 0) onChange?.();
}
