// The rows held at the top of the Transactions table: just added, and pending
// or upcoming while that line is open (topRows.js says which). They are MUI's
// pinned rows, which stay in view whatever the page, sort or search is. Hidden
// rows (upcoming while folded, and a section's other pages) are pinned too, at
// the bottom, with no height (`getRowHeight`), and TransactionRow.jsx doesn't
// render those: out of the table, but still the grid's, so an export has them.
//
// MUI treats a pinned row as outside the table: `getAllRowIds` leaves it out
// and `updateRows` ignores its deletion. `rowsApiRef` is the grid's `apiRef`
// without those two gaps; give it to whatever finds or removes rows (undo,
// other sessions' changes, deletes). It leaves out the suggested ones, which
// are pinned rows but not transactions.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DateTime } from "luxon";
import {
  gridAggregationModelSelector,
  gridFilterModelSelector,
  gridPaginatedVisibleSortedGridRowIdsSelector,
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

const isTransaction = (row) => row?.suggestion === undefined;

const sameIds = (a, b) =>
  a.length === b.length && a.every((id, index) => id === b[index]);

/**
 * @param {object} apiRef - the grid's
 * @param {object} options
 * @param {object[]} options.rows - the grid's rows as the page opens
 * @param {(row: object) => number} options.getRowId - a stable function
 * @param {number} options.pageSize - the rows a section shows at once
 * @param {boolean} options.hasChart - a chart of the table's rows is open
 * @param {(rows: object[]) => object[]} options.suggest - the rows of the
 *   suggested transactions, for the table's; the same function until what it
 *   goes by changes
 * @param {boolean} options.isIntroducing - the page opens with the upcoming
 *   line open when it has suggestions
 */
export default function useTopRows(
  apiRef,
  { rows, getRowId, pageSize, hasChart, suggest, isIntroducing },
) {
  // What the page opens with, so upcoming rows don't show for a moment first
  const [initial] = useState(() => {
    const suggestions = suggest(rows);
    const openLine =
      isIntroducing && suggestions.length > 0 ? "upcoming" : null;
    const { top, hidden, ...firstLines } = arrangeTopRows(rows, {
      suggestions,
      getRowId,
      addedIds: [],
      openLine,
      addedPage: 0,
      linePage: 0,
      pageSize,
      isSummarised: false,
      isFiltered: false,
      now: DateTime.now(),
    });
    return {
      openLine,
      lines: firstLines,
      pinnedRows: { top, bottom: hidden },
    };
  });
  const [lines, setLines] = useState(initial.lines);
  // Read and changed by event handlers, between renders
  const stateRef = useRef({
    topIds: initial.pinnedRows.top.map(getRowId),
    hiddenIds: initial.pinnedRows.bottom.map(getRowId),
    isMoving: false,
    addedIds: [],
    openLine: initial.openLine,
    addedPage: 0,
    linePage: 0,
  });
  const optionsRef = useRef({ pageSize, hasChart });

  // Makes `top` the rows at the top and `bottom` those not shown. A transaction
  // that leaves both goes back among the table's own, where the sort places it.
  const hold = useCallback(
    (top, bottom) => {
      const state = stateRef.current;
      const api = apiRef.current;
      const topIds = top.map(getRowId);
      const hiddenIds = bottom.map(getRowId);
      const leaving = [...state.topIds, ...state.hiddenIds]
        .filter((id) => !topIds.includes(id) && !hiddenIds.includes(id))
        .map((id) => api.getRow(id))
        .filter((row) => row && isTransaction(row));
      state.isMoving = true;
      state.topIds = topIds;
      state.hiddenIds = hiddenIds;
      try {
        // Not by changing the `pinnedRows` prop: a delete must unpin its row
        // at once
        api.unstable_setPinnedRows({ top, bottom });
        if (leaving.length > 0) api.updateRows(leaving);
      } finally {
        state.isMoving = false;
      }
    },
    [apiRef, getRowId],
  );

  const rowsApiRef = useMemo(
    () => ({
      get current() {
        const api = apiRef.current;
        if (!api) return api;
        const { topIds, hiddenIds } = stateRef.current;
        const heldIds = [...topIds, ...hiddenIds].filter((id) =>
          isTransaction(api.getRow(id)),
        );
        return Object.assign(Object.create(api), {
          getAllRowIds: () => [...heldIds, ...api.getAllRowIds()],
          updateRows: (updates) => {
            const deleted = updates
              .filter((update) => update._action === "delete")
              .map(getRowId);
            const { topIds: top, hiddenIds: others } = stateRef.current;
            const stays = (id) => !deleted.includes(id);
            const staying = (ids) =>
              ids.filter(stays).map((id) => api.getRow(id));
            if (![...top, ...others].every(stays))
              hold(staying(top), staying(others));
            api.updateRows(updates);
          },
        });
      },
    }),
    [apiRef, getRowId, hold],
  );

  const arrange = useCallback(() => {
    const api = rowsApiRef.current;
    if (!api?.state) return;
    const state = stateRef.current;
    const tableRows = api.getAllRowIds().map((id) => api.getRow(id));
    const { top, hidden, ...nextLines } = arrangeTopRows(tableRows, {
      suggestions: suggest(tableRows),
      getRowId,
      ...state,
      pageSize: optionsRef.current.pageSize,
      isSummarised: optionsRef.current.hasChart || isSummarised(apiRef),
      isFiltered: isFiltered(apiRef),
      now: DateTime.now(),
    });
    if (
      !sameIds(top.map(getRowId), state.topIds) ||
      !sameIds(hidden.map(getRowId), state.hiddenIds)
    )
      hold(top, hidden);
    setLines(nextLines);
  }, [apiRef, rowsApiRef, getRowId, hold, suggest]);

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
    // An installed app stays open for days: an upcoming row's day may have come
    document.addEventListener("visibilitychange", arrangeSoon);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", arrangeSoon);
      unsubscribes.forEach((unsubscribe) => unsubscribe());
    };
  }, [apiRef, arrange]);

  // The grid counts hidden rows as below the page's last one: Arrow Down or
  // Ctrl+End there would focus a row nobody sees
  useEffect(
    () =>
      apiRef.current.subscribeEvent("cellFocusIn", ({ id, field }) => {
        if (!stateRef.current.hiddenIds.includes(id)) return;
        const lastId = gridPaginatedVisibleSortedGridRowIdsSelector(apiRef).at(-1);
        if (lastId !== undefined) apiRef.current.setCellFocus(lastId, field);
      }),
    [apiRef],
  );

  // Stable, for the grid's prop of the same name (null: the usual height)
  const getRowHeight = useCallback(
    ({ id }) => (stateRef.current.hiddenIds.includes(id) ? 0 : null),
    [],
  );

  const change = (changes) => {
    Object.assign(stateRef.current, changes);
    arrange();
  };

  return {
    rowsApiRef,
    lines,
    /** The grid's `pinnedRows`, always the same: changes go to its API */
    pinnedRows: initial.pinnedRows,
    getRowHeight,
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
    /** Opens the "pending" or "upcoming" line, or folds it when it is open */
    toggleLine: (name) =>
      change({
        openLine: stateRef.current.openLine === name ? null : name,
        linePage: 0,
      }),
    setAddedPage: (addedPage) => change({ addedPage }),
    setLinePage: (linePage) => change({ linePage }),
  };
}
