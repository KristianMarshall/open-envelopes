import {
  AccountCircle,
  DeveloperMode,
  ExpandLess,
  Menu as MenuIcon,
} from "@mui/icons-material";
import {
  AppBar,
  Badge,
  IconButton,
  Toolbar,
  Tooltip,
  Typography,
  alpha,
  useMediaQuery,
} from "@mui/material";
import { useLocation, useRouteLoaderData } from "react-router";
import { use, useEffect, useState } from "react";
import { StateContext } from "../../Context";
import packageInfo from "../../../package.json";
import { routeIds, routes } from "../../Routes/routes";
import { useTheme } from "@mui/system";
import AccountMenu from "./AccountMenu";
import AssistantButton from "../../Assistant/AssistantButton";
import UndoTopBarButtons from "../../Undo/UndoTopBarButtons";
import PrivacyButton from "../../Privacy/PrivacyButton";
import { PRIVACY_IN_MENU } from "../../Privacy/privacyMode";
import usePageMediaQuery from "../../Hooks/usePageMediaQuery";
import SampleBanner from "../../SampleBudget/SampleBanner";
import { isSampleBudget } from "../../SampleBudget/sampleMode";
import { isNewerVersion } from "../../utils/version";
import { TOP_BAR_OPACITY, sendColoursToStoreApp } from "../../utils/storeApp";

function TopBar({ setSidebarOpen, sidebarOpen }) {
  const location = useLocation();
  const theme = useTheme();
  // The Accounts panel is beside the page from this width (RightSidebar)
  const isBig = usePageMediaQuery("up", "bg");
  const isSmall = useMediaQuery(theme.breakpoints.down("sm"));
  // On the narrowest phones the account menu has the privacy switch instead
  const privacyInMenu = useMediaQuery(PRIVACY_IN_MENU);

  const { updates } = useRouteLoaderData(routeIds.main) ?? {};
  const updateAvailable = isNewerVersion(updates?.latest, packageInfo.version);

  const [anchorEl, setAnchorEl] = useState(null);
  const { rightSidebarOpen, setRightSidebarOpen } = use(StateContext);
  useEffect(() => sendColoursToStoreApp(theme.palette), [theme.palette]);

  return (
    <>
      <AppBar
        sx={(theme) => ({
          zIndex: theme.zIndex.drawer + 5,
          // The palette's topBar colour (Theme/MainTheme.js): the accent, or
          // grey in the dark scheme unless the user chose the accent there too.
          // Only the background is see-through, with the page blurred behind it
          // (an opacity on the bar would fade its icons and the blur as well)
          backgroundColor: alpha(theme.palette.topBar.main, TOP_BAR_OPACITY),
          color: theme.palette.topBar.contrastText,
          backdropFilter: "blur(4px) saturate(1.5)",
        })}
        position="fixed"
      >
        <Toolbar>
          <IconButton
            color="inherit"
            aria-label="toggle sidebar"
            // The getting-started tour points at it (tours.js)
            data-tour="menu"
            onClick={() => {
              setSidebarOpen(!sidebarOpen);
              if (isSmall) setRightSidebarOpen(false);
            }}
            edge="start"
            sx={{ mr: { xs: 0.5, sm: 3 } }}
          >
            {/* The version, with its own dot, is in the sidebar
                (UpdateNotice.jsx), which a phone keeps closed */}
            <Badge color="warning" variant="dot" invisible={!isSmall || !updateAvailable}>
              <MenuIcon />
            </Badge>
          </IconButton>

          {/* The app icon's pale envelope on the dark scheme's bar. On the light
              scheme's bar, the accent at 75%, it was too pale to stand out, so
              there it is the whole icon, with its dark green background */}
          <img
            src={theme.palette.mode === "dark" ? "/logo-192x192.png" : "/icon-green-192x192.png"}
            alt="logo"
            width="36"
            height="36"
            style={{
              // Longhands only: mixing `margin` with `marginBottom` makes React
              // log an error when the breakpoint changes on a re-render
              marginTop: isSmall ? ".25rem" : ".5rem",
              marginRight: isSmall ? ".25rem" : ".5rem",
              marginBottom: "1rem",
              marginLeft: isSmall ? ".25rem" : ".5rem",
            }}
          />

          <Typography variant="h6" noWrap component="div" sx={{ flexGrow: 1 }}>
            {/* Short name below sm: the full one doesn't fit beside the icons */}
            {isSmall ? "OE" : "Open Envelopes"}
            {import.meta.env.MODE === "development" && (
              <>
                {!isSmall && " - Development "}
                {/* Smaller below sm, so OE and the 36px logo still fit a
                    360px phone in the development build */}
                <DeveloperMode fontSize={isSmall ? "small" : "medium"} />
              </>
            )}
          </Typography>
          {isSampleBudget && <SampleBanner />}
          {!privacyInMenu && <PrivacyButton />}
          <UndoTopBarButtons />
          <AssistantButton />
          <IconButton
            color="inherit"
            aria-label="account of current user"
            onClick={(e) => setAnchorEl(e.currentTarget)}
          >
            <AccountCircle />
          </IconButton>
          {[
            isBig && routes.Dashboard, // Only show the toggle button on the dashboard when its past the big breakpoint
            routes.Transactions,
            routes.catTran,
          ].includes(location.pathname) && (
            <Tooltip title="Show or hide envelope balances" enterDelay={750}>
              <IconButton
                color="inherit"
                aria-label="Envelope balances"
                aria-expanded={rightSidebarOpen}
                onClick={() => {
                  setRightSidebarOpen(!rightSidebarOpen);
                  if (isSmall) setSidebarOpen(false);
                }}
              >
                <ExpandLess
                  sx={{
                    transform: rightSidebarOpen
                      ? "rotate(90deg) scale(1,1)"
                      : "rotate(90deg) scale(1,-1)",
                    transition: "transform 0.4s",
                  }}
                />
              </IconButton>
            </Tooltip>
          )}
        </Toolbar>
      </AppBar>
      <AccountMenu anchorEl={anchorEl} setAnchorEl={setAnchorEl} />
    </>
  );
}

export default TopBar;
