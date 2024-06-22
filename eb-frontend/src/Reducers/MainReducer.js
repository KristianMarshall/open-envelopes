import catTransferReducer from "./CatTransfer.reducer";
import categoryReducer from "./Category.reducer";
import dashboardReducer from "./Dashboard.reducer";
import rightSidebarReducer from "./RightSidebar.reducer";
import sidebarReducer from "./Sidebar.reducer";
import transactionReducer from "./Transaction.reducer";
import historyReducer from "./History.reducer";

export default function MainReducer(state, action) {
  return {
    theme: state.theme,
    eventCallbacks: state.eventCallbacks,
    sidebar: sidebarReducer(state.sidebar, action),
    rightSidebar: rightSidebarReducer(state.rightSidebar, action),
    dashboard: dashboardReducer(state.dashboard, action),
    transactions: transactionReducer(state.transactions, action),
    catTransfer: catTransferReducer(state.catTransfer, action),
    categories: categoryReducer(state.categories, action),
    history: historyReducer(state.history, action),
  };
}
