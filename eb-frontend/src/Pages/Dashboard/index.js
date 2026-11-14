import { fetchWrapper } from "../../utils/api";
import { withGroupBalances } from "./envelopeCardText";

export async function loader({ request }) {
  const endDate = new URL(request.url).searchParams.get("endDate");

  const [dates, dashboard, categoryGroups] = await fetchWrapper({
    url: "dashboard",
    searchParams: { endDate },
  });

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
  // The list view's group headings show their group's balance
  withGroupBalances(dashboard);

  return { dates, dashboard, categoryGroups, endDate };
}

export { default } from "./Dashboard";
