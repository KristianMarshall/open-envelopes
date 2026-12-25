// Which transactions the top of the table holds, and what the strip above the
// table says about them (TopRowsStrip.jsx). Pure; useTopRows.js applies it.
//
// - Just added: rows added on this visit, newest first, until "Done"
// - Pending: every other pending row, oldest first, while its line is open
//
// A folded line's rows are in their ordinary place in the table. An open
// section holds all of its rows: those on its other pages are in neither place
// until its arrows show them, or they would sort in right below the section
// (pending ones with a later date than the rest) and read as more of it.
import { DateTime } from "luxon";

/** A pending transaction older than this (days) is highlighted */
export const OVERDUE_DAYS = 14;

const toDate = (value) =>
  DateTime.isDateTime(value) ? value : DateTime.fromISO(value);

const isUnsaved = (row) => row.newRow === true;

const pageOf = (rows, page, size) => {
  const lastPage = Math.max(0, Math.ceil(rows.length / size) - 1);
  const current = Math.min(page, lastPage);
  const first = current * size;
  return {
    rows: rows.slice(first, first + size),
    page: current,
    lastPage,
    first,
  };
};

/**
 * @param {object[]} rows - every row of the table
 * @param {object} options
 * @param {(row: object) => number} options.getRowId
 * @param {number[]} options.addedIds - rows added on this visit, newest first
 * @param {boolean} options.pendingOpen - the pending line is open
 * @param {number} options.addedPage, options.pendingPage - from 0
 * @param {number} options.pageSize - the rows a section shows at once
 * @param {boolean} options.isSummarised - the table is grouped, pivoted, or
 *   adds up its rows (totals, a chart): rows at the top would be missing from
 *   those, so only rows not saved yet stay there
 * @param {boolean} options.isFiltered - the pending line closes: the table
 *   itself answers a search, pending rows included
 * @param {DateTime} options.now
 * @returns {{ top: object[], onOtherPages: object[], added: object|null,
 *   pending: object|null }} the rows at the top, those on the sections' other
 *   pages, and each section's line (null: nothing to say)
 */
export function arrangeTopRows(
  rows,
  {
    getRowId,
    addedIds,
    pendingOpen,
    addedPage,
    pendingPage,
    pageSize,
    isSummarised,
    isFiltered,
    now,
  },
) {
  const byId = new Map(rows.map((row) => [getRowId(row), row]));
  // An undone row is gone, and comes back here when it is redone
  const added = addedIds.map((id) => byId.get(id)).filter(Boolean);
  if (isSummarised)
    return {
      top: added.filter(isUnsaved),
      onOtherPages: [],
      added: null,
      pending: null,
    };

  const addedShown = pageOf(added, addedPage, pageSize);
  const isAdded = new Set(addedIds);
  const pending = rows
    .filter(
      (row) => row.transactionPending === 1 && !isAdded.has(getRowId(row)),
    )
    .sort(
      (a, b) =>
        toDate(a.transactionDate) - toDate(b.transactionDate) ||
        a.transactionID - b.transactionID,
    );
  const pendingShown = pageOf(pending, pendingPage, pageSize);
  const isOpen = pendingOpen && !isFiltered;

  const line = ({ rows: shown, page, lastPage, first }, count) => ({
    count,
    page,
    lastPage,
    from: first + 1,
    to: first + shown.length,
  });
  const top = [...addedShown.rows, ...(isOpen ? pendingShown.rows : [])];
  const held = [
    // A search is answered by the table, so it finds these
    ...(isFiltered ? [] : added),
    ...(isOpen ? pending : []),
  ];
  return {
    top,
    onOtherPages: held.filter((row) => !top.includes(row)),
    added: added.length > 0 ? line(addedShown, added.length) : null,
    pending:
      pending.length > 0 && !isFiltered
        ? {
            ...line(pendingShown, pending.length),
            isOpen,
            total: pending.reduce((sum, row) => sum + row.transactionAmt, 0),
            oldestDays: Math.max(
              0,
              Math.floor(
                now
                  .startOf("day")
                  .diff(
                    toDate(pending[0].transactionDate).startOf("day"),
                    "days",
                  ).days,
              ),
            ),
          }
        : null,
  };
}
