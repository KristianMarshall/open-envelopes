import { NavLink } from "react-router-dom";
import { styled } from "@mui/material/styles";
import MuiDrawer from "@mui/material/Drawer";
import Toolbar from "@mui/material/Toolbar";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import { Tooltip, useMediaQuery, useTheme } from "@mui/material";
import { sidebarRoutes } from "../../Routes/routes";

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

export default function Sidebar({ sidebarOpen, setSidebarOpen }) {
  const theme = useTheme();
  const isSmall = useMediaQuery(theme.breakpoints.down("sm"));

  // const onMouseOverSidebar = (newOpen) => {
  //   if (!isLarger) setOpen(newOpen);
  // };

  return (
    <Drawer
      variant={isSmall ? "temporary" : "permanent"}
      open={sidebarOpen}
      isSmall={isSmall}
      onClose={() => setSidebarOpen(false)}
      // onMouseEnter={() => onMouseOverSidebar(true)}
      // onMouseLeave={() => onMouseOverSidebar(false)}
    >
      <Toolbar />
      <List>
        {sidebarRoutes.map((sidebarRoute, index) => (
          <NavLink
            key={index}
            to={sidebarRoute.path}
            onClick={() => {
              if (isSmall) setSidebarOpen(false);
            }}
            style={{
              textDecoration: "none",
              color: "inherit",
            }}
          >
            {({ isActive }) => (
              <ListItem disablePadding sx={{ display: "block" }}>
                <Tooltip
                  title={sidebarRoute.name}
                  placement="right"
                  disableHoverListener={sidebarOpen}
                  arrow
                >
                  <ListItemButton
                    selected={isActive}
                    sx={{
                      minHeight: 48,
                      justifyContent:
                        isSmall || sidebarOpen ? "initial" : "center",
                      px: 2.5,
                    }}
                  >
                    <ListItemIcon
                      sx={{
                        minWidth: 0,
                        mr: isSmall || sidebarOpen ? 3 : "auto",
                        justifyContent: "center",
                      }}
                    >
                      {sidebarRoute.icon}
                    </ListItemIcon>
                    <ListItemText
                      primary={sidebarRoute.name}
                      sx={{ opacity: isSmall || sidebarOpen ? 1 : 0 }}
                    />
                  </ListItemButton>
                </Tooltip>
              </ListItem>
            )}
          </NavLink>
        ))}
      </List>
    </Drawer>
  );
}
