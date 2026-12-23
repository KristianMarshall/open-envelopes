// The rows held at the top of the Transactions table: just added, and pending
// while that line is open (topRows.js says which). They are MUI's pinned rows,
// which stay in view whatever the page, sort or search is.
//
// MUI treats a pinned row as outside the table: `getAllRowIds` leaves it out
// and `updateRows` ignores its deletion. `rowsApiRef` is the grid's `apiRef`
// without those two gaps; give it to whatever finds or removes rows (undo,
// other sessions' changes, deletes).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DateTime } from "luxon";
import {
  gridAggregationModelSelector,
  gridFilterModelSelector,
  gridRowGroupingSanitizedModelSelector,
} from "#mui-x/dataGrid";
import { arrangeTopRows } from "./topRows";

const isFiltered = (apiRef) => {
  const { items, quickFilterValues = [] } = gridFilterModelSelector(apiRef);
  return items.length > 0 || quickFilterValues.some(Boolean);
};

const isSummarised = (apiRef) =>
  apiRef.current.state.pivoting.active ||
  gridRowGroupingSanitizedModelSelector(apiRef).length > 0 ||
  Object.keys(gridAggregationModelSelector(apiRef)).length > 0;

const sameIds = (a, b) =>
  a.length === b.length && a.every((id, index) => id === b[index]);

/**
 * @param {object} apiRef - the grid's
 * @param {object} options
 * @param {(row: object) => number} options.getRowId - a stable function
 * @param {number} options.pageSize - the rows a section shows at once
 * @param {boolean} options.hasChart - a chart of the table's rows is open
 */
export default function useTopRows(apiRef, { getRowId, pageSize, hasChart }) {
  const [lines, setLines] = useState({ added: null, pending: null });
  // Read and changed by event handlers, between renders
  const stateRef = useRef({
    topIds: [],
    isMoving: false,
    addedIds: [],
    pendingOpen: false,
    addedPage: 0,
    pendingPage: 0,
  });
  const optionsRef = useRef({ pageSize, hasChart });

  // Makes `ids` the rows at the top. A row that leaves goes back among the
  // table's own, where the sort places it.
  const moveToTop = useCallback(
    (ids) => {
      const state = stateRef.current;
      const api = apiRef.current;
      const leaving = state.topIds
        .filter((id) => !ids.includes(id))
        .map((id) => api.getRow(id))
        .filter(Boolean);
      state.isMoving = true;
      try {
        // Not the `pinnedRows` prop: a delete must unpin its row at once
        api.unstable_setPinnedRows({ top: ids.map((id) => api.getRow(id)) });
        state.topIds = ids;
        if (leaving.length > 0) api.updateRows(leaving);
      } finally {
        state.isMoving = false;
      }
    },
    [apiRef],
  );

  const rowsApiRef = useMemo(
    () => ({
      get current() {
        const api = apiRef.current;
        if (!api) return api;
        const { topIds } = stateRef.current;
        return Object.assign(Object.create(api), {
          getAllRowIds: () => [...topIds, ...api.getAllRowIds()],
          updateRows: (updates) => {
            const deleted = updates
              .filter((update) => update._action === "delete")
              .map(getRowId);
            const { topIds: current } = stateRef.current;
            if (current.some((id) => deleted.includes(id)))
              moveToTop(current.filter((id) => !deleted.includes(id)));
            api.updateRows(updates);
          },
        });
      },
    }),
    [apiRef, getRowId, moveToTop],
  );

  const arrange = useCallback(() => {
    const api = rowsApiRef.current;
    if (!api?.state) return;
    const state = stateRef.current;
    const { top, ...nextLines } = arrangeTopRows(
      api.getAllRowIds().map((id) => api.getRow(id)),
      {
        getRowId,
        ...state,
        pageSize: optionsRef.current.pageSize,
        isSummarised: optionsRef.current.hasChart || isSummarised(apiRef),
        isFiltered: isFiltered(apiRef),
        now: DateTime.now(),
      },
    );
    const ids = top.map(getRowId);
    if (!sameIds(ids, state.topIds)) moveToTop(ids);
    setLines(nextLines);
  }, [apiRef, rowsApiRef, getRowId, moveToTop]);

  useEffect(() => {
    optionsRef.current = { pageSize, hasChart };
    arrange();
  }, [arrange, pageSize, hasChart]);

  useEffect(() => {
    // Once the grid is done with the change it reports: a row that was saved
    // is still being taken out of edit mode, for one
    let timer;
    const arrangeSoon = () => {
      if (stateRef.current.isMoving) return;
      clearTimeout(timer);
      timer = setTimeout(arrange, 0);
    };
    const unsubscribes = [
      "rowsSet",
      "filterModelChange",
      "rowGroupingModelChange",
      "aggregationModelChange",
      "pivotModeChange",
    ].map((event) => apiRef.current.subscribeEvent(event, arrangeSoon));
    return () => {
      clearTimeout(timer);
      unsubscribes.forEach((unsubscribe) => unsubscribe());
    };
  }, [apiRef, arrange]);

  const change = (changes) => {
    Object.assign(stateRef.current, changes);
    arrange();
  };

  return {
    rowsApiRef,
    lines,
    /** Shows a row just put in the table (`updateRows`) under Just added */
    add: (id) =>
      change({ addedIds: [id, ...stateRef.current.addedIds], addedPage: 0 }),
    /** Takes a row out of Just added, back among the table's own, at once */
    remove: (id) =>
      change({
        addedIds: stateRef.current.addedIds.filter((added) => added !== id),
      }),
    /** Just added is done with: its rows go to their place, bar unsaved ones */
    finishAdded: () =>
      change({
        addedIds: stateRef.current.addedIds.filter(
          (id) => apiRef.current.getRow(id)?.newRow === true,
        ),
      }),
    togglePending: () =>
      change({ pendingOpen: !stateRef.current.pendingOpen, pendingPage: 0 }),
    setAddedPage: (addedPage) => change({ addedPage }),
    setPendingPage: (pendingPage) => change({ pendingPage }),
  };
}
