// The getting-started starter action: adds the starter envelopes in one
// request, records one undo step ("Undo add starter envelopes") and, when
// `showRows` (Budget Config is open), shows the rows in its grid, which keeps
// its own rows and gets no SSE event from this tab. The checklist then
// refreshes the loaders and opens the page; the envelopes tour adds them on
// the page and, at its end, can take the untouched ones out again ("Start
// blank").
import { fetchWrapper } from "../../utils/api";
import { dropStale, push } from "../../Undo/undoStack";
import { AT_END, getResource, removeRows, showAddedRows } from "../../Undo/undoResources";
import { starterOrder } from "../../Undo/resources/category";

/**
 * The starter set as saved (POST category/starter's `{ groups, envelopes }`)
 * as the `starter` step's data. The rows are Budget Config's: a group is a
 * heading row; `gridRowID` is also the Dashboard's row ID, so an undo on
 * either page finds them.
 */
export function starterEnvelopeData({ groups, envelopes }) {
  return {
    groups: groups.map((group) => {
      const gridRowID = `group-${group.catGroupID}`;
      return {
        id: gridRowID,
        index: AT_END,
        row: {
          catGroupID: group.catGroupID,
          categoryName: group.catGroupName,
          header: true,
          gridRowID,
        },
      };
    }),
    entries: envelopes.map((envelope) => ({
      id: envelope.categoryID,
      index: AT_END,
      row: { ...envelope, gridRowID: envelope.categoryID },
    })),
  };
}

/** Adds the starter set; resolves to its `starter` step's data */
export async function addStarterEnvelopes({ showRows }) {
  const data = starterEnvelopeData(
    await fetchWrapper({ method: "POST", url: "category/starter" }),
  );
  push({ resource: "category", kind: "starter", data });
  if (showRows)
    for (const [name, entry] of starterOrder(data))
      await showAddedRows(name, [entry]);
  return data;
}

/**
 * The envelopes tour's "Start blank": takes out the starter envelopes (the
 * `starter` step's data) that are still as they came, $0 and their own name,
 * and then the starter groups left empty, through the undo resources' own
 * deletes (an open Budget Config drops their rows). Envelopes the user added
 * or changed stay, and so do their groups. Undo's "add starter envelopes"
 * step goes with them (its rows are gone).
 */
export async function removeUntouchedStarter({ groups, entries }) {
  const saved = await fetchWrapper({ url: "category" });
  const now = new Map(saved.filter((row) => !row.categoryDeleted).map((row) => [row.categoryID, row]));
  const untouched = entries.filter((entry) => {
    const row = now.get(entry.id);
    return row && Number(row.categoryBudget) === 0 && row.categoryName === entry.row.categoryName;
  });
  await removeRows(getResource("category"), untouched);
  untouched.forEach((entry) => now.delete(entry.id));
  const empty = groups.filter(
    (group) => ![...now.values()].some((row) => row.catGroupID === group.row.catGroupID),
  );
  await removeRows(getResource("catGroup"), empty);
  dropStale({ table: "category", data: { categoryID: entries[0]?.id } });
}
