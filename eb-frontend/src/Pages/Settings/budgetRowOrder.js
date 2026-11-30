// Where an envelope sits in Budget Config's rows: each group's heading, then
// its envelopes, saved ones by ID as the loader lists them. The grid keeps its
// own rows (for undo), so an envelope that changes group, or that another
// session adds, would stay where it is; the page asks `misplacedIndex` after
// the rows change and moves what it finds to `targetIndex`.
//
//   const from = misplacedIndex(rows);          // -1 when all is in place
//   const to = targetIndex(rows, from);         // index once it is taken out
//
// `rows` are the grid's row models in order: a heading has `header: true` and
// its group's `catGroupID`, an envelope its `catGroupID`, `categoryID` and,
// while unsaved, `newRow` (those go first in their group).

/**
 * The index of the first envelope that is not under its group's heading, or -1.
 * An envelope whose group has no heading in the rows is left alone.
 */
export function misplacedIndex(rows) {
  let heading;
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (row.header) {
      heading = row;
    } else if (
      heading?.catGroupID !== row.catGroupID &&
      rows.some((other) => other.header && other.catGroupID === row.catGroupID)
    ) {
      return i;
    }
  }
  return -1;
}

/**
 * Where the envelope at `from` belongs, as an index into the rows once it is
 * taken out: right under its group's heading when it is unsaved, else before
 * the first saved envelope of the group with a higher ID (the end of the group
 * when none). -1 when the group has no heading.
 */
export function targetIndex(rows, from) {
  const row = rows[from];
  const others = rows.filter((_, i) => i !== from);
  const heading = others.findIndex(
    (other) => other.header && other.catGroupID === row.catGroupID,
  );
  if (heading < 0) return -1;
  let i = heading + 1;
  if (row.newRow) return i;
  while (i < others.length && !others[i].header) {
    if (!others[i].newRow && others[i].categoryID > row.categoryID) break;
    i += 1;
  }
  return i;
}
