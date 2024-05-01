import {
  useMediaQuery,
  useTheme,
  List,
  Toolbar,
  Drawer as MuiDrawer,
  styled,
} from "@mui/material";
import { sidebarRoutes } from "../../Routes/routes";
import SidebarLink from "./SidebarLink";
import { setSidebarOpen } from "../../Actions/Sidebar.actions";
import useProvidedState from "../../Hooks/useProvidedState";

const drawerWidth = 240;

const openedMixin = (theme) => ({
  width: drawerWidth,
  transition: theme.transitions.create("width", {
    easing: theme.transitions.easing.sharp,
    duration: theme.transitions.duration.enteringScreen,
  }),
  overflowX: "hidden",
});

const closedMixin = (theme) => ({
  transition: theme.transitions.create("width", {
    easing: theme.transitions.easing.sharp,
    duration: theme.transitions.duration.leavingScreen,
  }),
  overflowX: "hidden",
  width: `calc(${theme.spacing(7)} + 1px)`,
  [theme.breakpoints.up("sm")]: {
    width: `calc(${theme.spacing(8)} + 1px)`,
  },
});

const Drawer = styled(MuiDrawer, {
  shouldForwardProp: (prop) => prop !== "isSmall",
})(({ theme, open, isSmall }) => ({
  width: drawerWidth,
  flexShrink: 0,
  zIndex: 1075,
  whiteSpace: "nowrap",
  boxSizing: "border-box",
  ...((isSmall || open) && {
    ...openedMixin(theme),
    "& .MuiDrawer-paper": openedMixin(theme),
  }),
  ...(!isSmall &&
    !open && {
      ...closedMixin(theme),
      "& .MuiDrawer-paper": closedMixin(theme),
    }),
}));

export default function Sidebar() {
  const { sidebar, dispatch } = useProvidedState();
  const theme = useTheme();
  const isSmall = useMediaQuery(theme.breakpoints.down("sm"));

  // const onMouseOverSidebar = (newOpen) => {
  //   if (!isLarger) setOpen(newOpen);
  // };

  return (
    <Drawer
      variant={isSmall ? "temporary" : "permanent"}
      open={sidebar.open}
      isSmall={isSmall}
      onClose={() => setSidebarOpen(false)(dispatch)}
      // onMouseEnter={() => onMouseOverSidebar(true)}
      // onMouseLeave={() => onMouseOverSidebar(false)}
    >
      <Toolbar />
      {/* Links at the top of the sidebar */}
      <List>
        {sidebarRoutes
          .filter((sidebarRoute) => !sidebarRoute.location)
          .map((sidebarRoute, index) => (
            <SidebarLink
              sidebarRoute={sidebarRoute}
              key={index}
              isSmall={isSmall}
              setSidebarOpen={(newState) => setSidebarOpen(newState)(dispatch)}
              sidebarOpen={sidebar.open}
            />
          ))}
      </List>
      {/* Links at the bottom of the sidebar */}
      <List sx={{ marginTop: "auto" }}>
        {sidebarRoutes
          .filter((sidebarRoute) => sidebarRoute.location === "bottom")
          .map((sidebarRoute, index) => (
            <SidebarLink
              sidebarRoute={sidebarRoute}
              key={index}
              isSmall={isSmall}
              setSidebarOpen={(newState) => setSidebarOpen(newState)(dispatch)}
              sidebarOpen={sidebar.open}
            />
          ))}
      </List>
    </Drawer>
  );
}
