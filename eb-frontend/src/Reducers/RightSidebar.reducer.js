import { actionTypes } from "../Actions/RightSidebar.actions";

export default function rightSidebarReducer(state, action) {
  switch (action.type) {
    case actionTypes.SET_RIGHT_SIDEBAR_OPEN:
      return {
        ...state,
        open: action.payload === undefined ? !state.open : action.payload,
      };
    case actionTypes.RIGHT_SIDEBAR_FETCHING:
      return {
        ...state,
        fetching: action.payload,
      };
    case actionTypes.RIGHT_SIDEBAR_FETCHED:
      return {
        ...state,
        fetching: false,
        accounts: action.payload.accounts,
        categoryBalances: action.payload.categoryBalances,
      };
    default:
      return state;
  }
}
