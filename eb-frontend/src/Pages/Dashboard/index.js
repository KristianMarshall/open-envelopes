import { fetchWrapper } from "../../utils/api";

export async function loader({ request }) {
  const monthDelta = new URL(request.url).searchParams.get("monthDelta");

  const [dates, dashboard, categoryGroups] = await fetchWrapper({
    url: "dashboard",
    searchParams: { monthDelta },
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
      Envelope: categoryGroups[catGroup.catGroupID - 1].catGroupName,
      catGroupID: catGroup.catGroupID,
      header: true,
    });
  });

  //create id for each row for easier reference
  dashboard.forEach((row, index) => (row.id = index));

  return { dates, dashboard, categoryGroups, monthDelta };
}

export { default } from "./Dashboard";
