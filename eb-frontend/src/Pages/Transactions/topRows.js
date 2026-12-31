// Which transactions the top of the table holds, and what the strip above the
// table says about them (TopRowsStrip.jsx). Pure; useTopRows.js applies it.
//
// - Just added: rows added on this visit, newest first, until "Done"
// - Pending: every other pending row up to today, oldest first, while its line
//   is open
// - Upcoming: pending rows dated after today, and suggested transactions
//   (suggestions.js), soonest first, while its line is open
//
// One line is open at a time, so the rows at the top leave room for the table.
// Folded, pending rows are in their ordinary place in the table and upcoming
// ones are out of it: newest first, they would sit above everything until their
// day comes. An open section holds all of its rows: those on its other pages
// are in neither place until its arrows show them, or they would sort in right
// below the section and read as more of it.
//
// A suggested one is not a transaction: it is only ever shown in its section,
// and no count or total of transactions has it.
import { DateTime } from "luxon";

/** A pending transaction older than this (days) is highlighted */
export const OVERDUE_DAYS = 14;

const toDate = (value) =>
  DateTime.isDateTime(value) ? value : DateTime.fromISO(value);

const isUnsaved = (row) => row.newRow === true;

const byDate = (a, b) =>
  toDate(a.transactionDate) - toDate(b.transactionDate) ||
  (a.transactionID ?? 0) - (b.transactionID ?? 0);

const totalOf = (rows) =>
  rows.reduce((sum, row) => sum + row.transactionAmt, 0);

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
 * @param {object[]} options.suggestions - the suggested transactions' rows
 * @param {(row: object) => number} options.getRowId
 * @param {number[]} options.addedIds - rows added on this visit, newest first
 * @param {"pending"|"upcoming"|null} options.openLine - the line that is open
 * @param {number} options.addedPage, options.linePage - from 0
 * @param {number} options.pageSize - the rows a section shows at once
 * @param {boolean} options.isSummarised - the table is grouped, pivoted, or
 *   adds up its rows (totals, a chart): rows at the top would be missing from
 *   those, so only rows not saved yet stay there
 * @param {boolean} options.isFiltered - the pending and upcoming lines close:
 *   the table itself answers a search, their rows included
 * @param {DateTime} options.now
 * @returns {{ top: object[], hidden: object[], added: object|null,
 *   pending: object|null, upcoming: object|null }} the rows at the top, those
 *   not shown anywhere (upcoming while folded, and the sections' other pages),
 *   and each section's line (null: nothing to say)
 */
export function arrangeTopRows(
  rows,
  {
    suggestions,
    getRowId,
    addedIds,
    openLine,
    addedPage,
    linePage,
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
      hidden: [],
      added: null,
      pending: null,
      upcoming: null,
    };

  const addedShown = pageOf(added, addedPage, pageSize);
  const isAdded = new Set(addedIds);
  const today = now.startOf("day");
  const dayOf = (row) => toDate(row.transactionDate).startOf("day");
  const allPending = rows
    .filter(
      (row) => row.transactionPending === 1 && !isAdded.has(getRowId(row)),
    )
    .sort(byDate);
  const pending = allPending.filter((row) => dayOf(row) <= today);
  const upcoming = allPending.filter((row) => dayOf(row) > today);
  const expected = [...upcoming, ...suggestions].sort(byDate);

  const line = ({ rows: shown, page, lastPage, first }, count) => ({
    count,
    page,
    lastPage,
    from: first + 1,
    to: first + shown.length,
  });
  const open = isFiltered ? null : openLine;
  const openShown = pageOf(
    { pending, upcoming: expected }[open] ?? [],
    linePage,
    pageSize,
  );
  // A line that opens: what it says, and its page while it is open
  const openable = (name, sectionRows) => ({
    ...line(
      name === open ? openShown : pageOf(sectionRows, 0, pageSize),
      sectionRows.length,
    ),
    isOpen: name === open,
  });

  const top = [...addedShown.rows, ...openShown.rows];
  // A search is answered by the table, so it finds all of these
  const held = isFiltered
    ? []
    : [...added, ...(open === "pending" ? pending : []), ...upcoming];
  return {
    top,
    hidden: held.filter((row) => !top.includes(row)),
    added: added.length > 0 ? line(addedShown, added.length) : null,
    pending:
      pending.length > 0 && !isFiltered
        ? {
            ...openable("pending", pending),
            total: totalOf(pending),
            oldestDays: Math.floor(today.diff(dayOf(pending[0]), "days").days),
          }
        : null,
    upcoming:
      expected.length > 0 && !isFiltered
        ? {
            ...openable("upcoming", expected),
            suggested: suggestions.length,
            total: totalOf(upcoming),
            nextDate: (upcoming[0] ?? expected[0]).transactionDate,
          }
        : null,
  };
}
