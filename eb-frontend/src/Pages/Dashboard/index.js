import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import { buildMap } from "../../utils/common";
import { withGroupBalances } from "./envelopeCardText";

const ACCOUNT_TRANSFER = 2;

export async function loader({ request }) {
  const endDate =
    new URL(request.url).searchParams.get("endDate") ??
    DateTime.now().toISODate(); // the browser's date, the server's clock is UTC

  const [[dates, dashboard, categoryGroups], allCategories] = await Promise.all([
    fetchWrapper({ url: "dashboard", searchParams: { endDate } }),
    // The envelope pickers of the phone's "Move money here" dialog
    fetchWrapper({ url: "category" }),
  ]);
  // Like Envelope Transfer, leave out Account Transfer (by its ID, not its
  // position)
  const categories = allCategories.filter(
    (category) => category.categoryID !== ACCOUNT_TRANSFER,
  );
  const categoryGroupMap = buildMap(categoryGroups, "catGroupID");

  //Splices in category group headers into the data
  let spliceLocation = [];
  let lastCatGroupId = -1;
  dashboard.forEach((row, index) => {
    if (row.catGroupID !== lastCatGroupId) {
      lastCatGroupId = row.catGroupID;
      spliceLocation.push({ index, catGroupID: row.catGroupID });
    }
  });
  spliceLocation.forEach((catGroup, i) => {
    if (i === 0) return;
    dashboard.splice(catGroup.index + i - 1, 0, {
      Envelope: categoryGroups[catGroup.catGroupID - 1]?.catGroupName,
      catGroupID: catGroup.catGroupID,
      header: true,
    });
  });

  //create id for each row for easier reference
  dashboard.forEach((row, index) => (row.id = index));
  // The grid's row ID, stable across refreshes (the undo history finds rows by
  // it; `id` is a position), and the frequency the dashboard query leaves out,
  // which an undone envelope delete needs to restore
  const frequencies = new Map(
    categories.map((category) => [category.categoryID, category.timeOpID]),
  );
  dashboard.forEach((row) => {
    row.gridRowID = row.header ? `group-${row.catGroupID}` : row.categoryID;
    if (!row.header) row.timeOpID = frequencies.get(row.categoryID);
  });
  // The list view's group headings show their group's balance
  withGroupBalances(dashboard);

  return {
    dates,
    dashboard,
    categoryGroups,
    categories,
    categoryGroupMap,
    endDate,
  };
}

export { default } from "./Dashboard";
