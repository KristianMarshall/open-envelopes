import rightSidebarReducer from "./RightSidebar.reducer";
import sidebarReducer from "./Sidebar.reducer";

export default function MainReducer(state, action) {
  return {
    theme: state.theme,
    eventCallbacks: state.eventCallbacks,
    sidebar: sidebarReducer(state.sidebar, action),
    rightSidebar: rightSidebarReducer(state.rightSidebar, action),
  };
}
