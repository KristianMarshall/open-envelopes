export const actionTypes = {
  SET_SIDEBAR_OPEN: "SET_SIDEBAR_OPEN",
};

export const setSidebarOpen = (isOpen) => (dispatch) => {
  return dispatch({
    type: actionTypes.SET_SIDEBAR_OPEN,
    payload: isOpen,
  });
};
