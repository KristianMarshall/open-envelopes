import { fetchWrapper } from "../utils/api";

export const actionTypes = {
  CATEGORY_FETCHING: "CATEGORY_FETCHING",
  CATEGORY_FETCHED: "CATEGORY_FETCHED",
  CATEGORY_CREATED: "CATEGORY_CREATED",
  CATEGORY_UPDATED: "CATEGORY_UPDATED",
  CATEGORY_DELETED: "CATEGORY_DELETED",
};

export const fetchCategories = () => async (dispatch) => {
  dispatch({ type: actionTypes.CATEGORY_FETCHING });

  const [categories, categoryGroups] = await Promise.all([
    fetchWrapper({ url: "category" }),
    fetchWrapper({ url: "category/group" }),
  ]);

  dispatch({
    type: actionTypes.CATEGORY_FETCHED,
    payload: { categories, categoryGroups },
  });
};
