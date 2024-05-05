import { actionTypes } from "../Actions/Dashboard.actions";

export default function dashboardReducer(state, action) {
  switch (action.type) {
    case actionTypes.DASHBOARD_FETCHING:
      return {
        ...state,
        fetching: true,
      };
    case actionTypes.DASHBOARD_FETCHED:
      return {
        ...state,
        ...action.payload,
        fetching: false,
      };
    default:
      return state;
  }
}
