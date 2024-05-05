import dashboardReducer from "./Dashboard.reducer";
import rightSidebarReducer from "./RightSidebar.reducer";
import sidebarReducer from "./Sidebar.reducer";
import transactionReducer from "./Transaction.reducer";

export default function MainReducer(state, action) {
  return {
    theme: state.theme,
    eventCallbacks: state.eventCallbacks,
    sidebar: sidebarReducer(state.sidebar, action),
    rightSidebar: rightSidebarReducer(state.rightSidebar, action),
    dashboard: dashboardReducer(state.dashboard, action),
    transactions: transactionReducer(state.transactions, action),
  };
}
