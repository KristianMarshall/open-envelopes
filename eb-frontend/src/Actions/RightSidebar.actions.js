import { fetchWrapper } from "../utils/api";

export const actionTypes = {
  SET_RIGHT_SIDEBAR_OPEN: "SET_RIGHT_SIDEBAR_OPEN",
  RIGHT_SIDEBAR_FETCHING: "RIGHT_SIDEBAR_FETCHING",
  RIGHT_SIDEBAR_FETCHED: "RIGHT_SIDEBAR_FETCHED",
};

export const setRightSidebarOpen = (isOpen) => (dispatch) => {
  return dispatch({
    type: actionTypes.SET_RIGHT_SIDEBAR_OPEN,
    payload: isOpen,
  });
};

export const fetchRightSidebar = () => async (dispatch) => {
  dispatch({
    type: actionTypes.RIGHT_SIDEBAR_FETCHING,
    payload: true,
  });

  const [accounts, categoryBalances] = await Promise.all([
    fetchWrapper({
      url: "account/balance",
      searchParams: { filterHidden: false },
    }),
    fetchWrapper({
      url: "category/balance",
      searchParams: { filterHidden: true },
    }),
  ]);

  dispatch({
    type: actionTypes.RIGHT_SIDEBAR_FETCHED,
    payload: { accounts, categoryBalances },
  });
};
