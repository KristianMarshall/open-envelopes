import { NavLink, useMatch, useResolvedPath } from "react-router";
import SidebarItem from "./SidebarItem";

// One sidebar entry: the list item's button is the link itself, so it is one
// Tab stop (NavLink also marks the current page with aria-current)
export default function SidebarLink({
  sidebarRoute,
  sidebarOpen,
  setSidebarOpen,
  isSmall,
}) {
  const { pathname } = useResolvedPath(sidebarRoute.path);
  // The Dashboard ("/") is current only on its own page, the others also on
  // their sub-pages (Settings' tabs)
  const isActive = !!useMatch({ path: pathname, end: pathname === "/" });

  return (
    <SidebarItem
      name={sidebarRoute.name}
      icon={sidebarRoute.icon}
      sidebarOpen={sidebarOpen}
      isSmall={isSmall}
      component={NavLink}
      nativeButton={false}
      to={sidebarRoute.path}
      // The getting-started tour points at it (tours.js): menu-settings
      data-tour={`menu-${sidebarRoute.name.toLowerCase().replaceAll(" ", "-")}`}
      onClick={() => {
        if (isSmall) setSidebarOpen(false);
      }}
      selected={isActive}
    />
  );
}
