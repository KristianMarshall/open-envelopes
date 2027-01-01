import { Fragment } from "react";
import {
  Box,
  Divider,
  useMediaQuery,
  useTheme,
  List,
  Toolbar,
  Drawer as MuiDrawer,
  styled,
} from "@mui/material";
import { Feedback } from "@mui/icons-material";
import { useRouteLoaderData } from "react-router";
import { routeIds, sidebarRoutes } from "../../Routes/routes";
import SidebarLink from "./SidebarLink";
import SidebarItem from "./SidebarItem";
import UpdateNotice from "./UpdateNotice";
import useFeedback from "../Feedback/useFeedback";
import { isSampleBudget } from "../../SampleBudget/sampleMode";
import { useTourActive } from "../GettingStarted/tour";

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
  const { hasInvestments } = useRouteLoaderData(routeIds.main) ?? {};
  // During a getting-started tour the phone's drawer is one of its stops: the
  // focus stays in the tour's popover, not trapped in the drawer
  const touring = useTourActive();
  const { openFeedback, feedbackDialog } = useFeedback();

  // const onMouseOverSidebar = (newOpen) => {
  //   if (!isLarger) setOpen(newOpen);
  // };

  return (
    <>
      <Drawer
        variant={isSmall ? "temporary" : "permanent"}
        open={sidebarOpen}
        isSmall={isSmall}
        onClose={() => setSidebarOpen(false)}
        ModalProps={
          touring
            ? { disableEnforceFocus: true, disableAutoFocus: true, disableRestoreFocus: true }
            : {}
        }
        // onMouseEnter={() => onMouseOverSidebar(true)}
        // onMouseLeave={() => onMouseOverSidebar(false)}
      >
        {/* Room for the top bar in the drawer a phone opens over it; docked,
            the drawer starts below the top bar (Theme/MainTheme.js) */}
        {isSmall && <Toolbar />}
        {/* Links at the top of the sidebar */}
        <List>
          {sidebarRoutes
            .filter(
              (sidebarRoute) =>
                !sidebarRoute.location &&
                (hasInvestments || !sidebarRoute.needsInvestments),
            )
            .map((sidebarRoute) => (
              <Fragment key={sidebarRoute.path}>
                {sidebarRoute.startsGroup && <Divider component="li" sx={{ my: 1 }} />}
                <SidebarLink
                  sidebarRoute={sidebarRoute}
                  isSmall={isSmall}
                  setSidebarOpen={setSidebarOpen}
                  sidebarOpen={sidebarOpen}
                />
              </Fragment>
            ))}
        </List>
        {/* At the bottom of the sidebar */}
        <Box sx={{ marginTop: "auto" }}>
          <UpdateNotice wide={isSmall || sidebarOpen} />
          <List>
            {/* The sample budget reaches no server */}
            {!isSampleBudget && (
              <SidebarItem
                name="Send feedback"
                icon={<Feedback />}
                sidebarOpen={sidebarOpen}
                isSmall={isSmall}
                onClick={() => {
                  if (isSmall) setSidebarOpen(false);
                  openFeedback();
                }}
              />
            )}
            {sidebarRoutes
              .filter((sidebarRoute) => sidebarRoute.location === "bottom")
              .map((sidebarRoute) => (
                <SidebarLink
                  sidebarRoute={sidebarRoute}
                  key={sidebarRoute.path}
                  isSmall={isSmall}
                  setSidebarOpen={setSidebarOpen}
                  sidebarOpen={sidebarOpen}
                />
              ))}
          </List>
        </Box>
      </Drawer>
      {/* Beside the drawer, which a phone closes */}
      {feedbackDialog}
    </>
  );
}
