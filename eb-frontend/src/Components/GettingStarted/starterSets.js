// The getting-started checklist's two starter actions. Each adds its set in
// one request, records one undo step ("Undo add 3 accounts", "Undo add starter
// envelopes") and, when `showRows` (the page that lists them is open), shows
// the rows in its grid, which keeps its own rows and gets no SSE event from
// this tab. The checklist then refreshes the loaders and opens the page.
import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import { push } from "../../Undo/undoStack";
import { AT_END, showAddedRows } from "../../Undo/undoResources";
import { starterOrder } from "../../Undo/resources/category";
import { toGridAccount } from "../../Pages/Settings/accountRows";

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

/**
 * The starter accounts as saved as a `create` step's entries: Settings >
 * Accounts' rows, first in its grid (budget accounts come first, and there
 * were none).
 */
export const starterAccountEntries = (accounts) =>
  accounts.map((account, index) => {
    const row = toGridAccount(account);
    return { id: row.gridRowID, index, row };
  });

export async function addStarterAccounts({ showRows }) {
  const accounts = await fetchWrapper({
    method: "POST",
    url: "account/starter",
    body: { today: DateTime.now().toISODate() },
  });
  const entries = starterAccountEntries(accounts);
  push({ resource: "account", kind: "create", data: { entries } });
  if (showRows) await showAddedRows("account", entries);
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
