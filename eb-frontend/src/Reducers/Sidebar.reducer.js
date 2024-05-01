import { actionTypes } from "../Actions/Sidebar.actions";

export default function sidebarReducer(state, action) {
  switch (action.type) {
    case actionTypes.SET_SIDEBAR_OPEN:
      return {
        ...state,
        open: action.payload === undefined ? !state.open : action.payload,
      };
    default:
      return state;
  }
}
