// The getting-started checklist's starter action: adds the starter envelopes
// in one request, records one undo step ("Undo add starter envelopes") and,
// when `showRows` (Budget Config is open), shows the rows in its grid, which
// keeps its own rows and gets no SSE event from this tab. The checklist then
// refreshes the loaders and opens the page.
import { fetchWrapper } from "../../utils/api";
import { push } from "../../Undo/undoStack";
import { AT_END, showAddedRows } from "../../Undo/undoResources";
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

export async function addStarterEnvelopes({ showRows }) {
  const data = starterEnvelopeData(
    await fetchWrapper({ method: "POST", url: "category/starter" }),
  );
  push({ resource: "category", kind: "starter", data });
  if (!showRows) return;
  for (const [name, entry] of starterOrder(data))
    await showAddedRows(name, [entry]);
}
