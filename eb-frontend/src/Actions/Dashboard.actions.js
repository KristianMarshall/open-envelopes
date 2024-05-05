import { fetchWrapper } from "../utils/api";

export const actionTypes = {
  DASHBOARD_FETCHING: "DASHBOARD_FETCHING",
  DASHBOARD_FETCHED: "DASHBOARD_FETCHED",
};

export const fetchDashboard = (endDate) => async (dispatch) => {
  dispatch({ type: actionTypes.DASHBOARD_FETCHING });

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

  dispatch({
    type: actionTypes.DASHBOARD_FETCHED,
    payload: { dates, dashboard, categoryGroups, endDate },
  });
};
