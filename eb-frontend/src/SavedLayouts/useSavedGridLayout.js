// Used only by StripedDataGrid: restores a table's saved columns when it
// mounts and saves what the user changes (widths, order, hidden, pinned).
// A change is saved only if the user made it; see the listeners below.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  gridColumnFieldsSelector,
  gridColumnVisibilityModelSelector,
  gridListViewSelector,
  gridVirtualizationEnabledSelector,
} from "#mui-x/dataGrid";
import { isAutoChange, trackAutoColumns } from "./autoColumns";
import {
  applyLayout,
  withMovedColumn,
  withPinned,
  withVisibilityChange,
  withWidth,
} from "./gridLayout";
import { readSaved, writeSaved } from "./storage";

/**
 * @param {string} [layoutId] - the table's ID in the registry; none saves nothing
 * @returns {{ columns: object[], initialState: object, widths: object }} the
 *   props for the grid, and the widths changed since it mounted (for its cap)
 */
export default function useSavedGridLayout(
  layoutId,
  apiRef,
  pageColumns,
  pageInitialState,
) {
  // Most pages make a new `columns` array on each render, and MUI then
  // rebuilds its order and widths from it, so the layout goes on each one.
  // Saving doesn't change this array: the grid already shows the change.
  const columns = useMemo(
    () => applyLayout(readSaved(layoutId), pageColumns).columns,
    [layoutId, pageColumns],
  );
  const [initialState] = useState(
    () =>
      applyLayout(readSaved(layoutId), pageColumns, pageInitialState)
        .initialState,
  );
  const [widths, setWidths] = useState({});

  const pageFieldsRef = useRef([]);
  useEffect(() => {
    pageFieldsRef.current = pageColumns.map((column) => column.field);
  }, [pageColumns]);

  useEffect(() => {
    if (!layoutId) return undefined;
    const api = apiRef.current;
    const save = (change) => writeSaved(layoutId, change(readSaved(layoutId)));

    // A pivot and printing swap the columns for a while and put them back.
    // (Printing is the only thing that turns virtualization off here.)
    const isBorrowed = () =>
      Boolean(api.state.pivoting?.active) ||
      !gridVirtualizationEnabledSelector(apiRef);
    const isSaving = () => !isBorrowed() && !gridListViewSelector(apiRef);

    // MUI publishes this for a drag only: the assistant's moves use
    // `columnIndexChange`
    const onOrder = ({ column }) => {
      if (!isSaving()) return;
      save((layout) =>
        withMovedColumn(
          layout,
          pageFieldsRef.current,
          column.field,
          gridColumnFieldsSelector(apiRef),
          api.getPinnedColumns(),
        ),
      );
    };

    // A drag's end or an auto-size; the app never sets a width itself
    const onWidth = ({ colDef, width }) => {
      if (!isSaving()) return;
      save((layout) => withWidth(layout, colDef.field, width));
      setWidths((current) => ({ ...current, [colDef.field]: width }));
    };

    const onPinned = (model) => {
      if (isSaving()) save((layout) => withPinned(layout, model));
    };

    // The charts panel changes the grouping and, in the same tick, shows and
    // hides the grouped columns itself
    let isGroupingChange = false;
    const onGrouping = () => {
      isGroupingChange = true;
      queueMicrotask(() => {
        isGroupingChange = false;
      });
    };

    let visibility = gridColumnVisibilityModelSelector(apiRef);
    const onVisibility = (model) => {
      if (isBorrowed()) return;
      const before = visibility;
      visibility = model;
      if (isAutoChange(apiRef) || isGroupingChange || !isSaving()) return;
      save((layout) => withVisibilityChange(layout, before, model));
    };

    const stopTracking = trackAutoColumns(apiRef, layoutId);
    const unsubscribes = [
      api.subscribeEvent("columnOrderChange", onOrder),
      api.subscribeEvent("columnWidthChange", onWidth),
      api.subscribeEvent("pinnedColumnsChange", onPinned),
      api.subscribeEvent("rowGroupingModelChange", onGrouping),
      api.subscribeEvent("columnVisibilityModelChange", onVisibility),
    ];
    return () => {
      stopTracking();
      unsubscribes.forEach((unsubscribe) => unsubscribe());
    };
  }, [apiRef, layoutId]);

  return { columns, initialState, widths };
}
