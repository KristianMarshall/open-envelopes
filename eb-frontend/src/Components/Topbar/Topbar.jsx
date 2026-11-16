import {
  AccountCircle,
  DeveloperMode,
  ExpandLess,
  Menu as MenuIcon,
} from "@mui/icons-material";
import {
  AppBar,
  IconButton,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { useLocation } from "react-router";
import { use, useState } from "react";
import { StateContext } from "../../Context";
import { routes } from "../../Routes/routes";
import { useTheme } from "@mui/system";
import AccountMenu from "./AccountMenu";
import AssistantButton from "../../Assistant/AssistantButton";
import UndoTopBarButtons from "../../Undo/UndoTopBarButtons";
import packageInfo from "../../../package.json";
import usePageMediaQuery from "../../Hooks/usePageMediaQuery";

function TopBar({ setSidebarOpen, sidebarOpen, darkMode, setDarkMode }) {
  const location = useLocation();
  const theme = useTheme();
  // The Accounts panel is beside the page from this width (RightSidebar)
  const isBig = usePageMediaQuery("up", "bg");
  const isSmall = useMediaQuery(theme.breakpoints.down("sm"));

  const [anchorEl, setAnchorEl] = useState(null);
  const { rightSidebarOpen, setRightSidebarOpen } = use(StateContext);

  return (
    <>
      <AppBar
        sx={(theme) => ({
          zIndex: theme.zIndex.drawer + 5,
          backgroundColor:
            theme.palette.mode === "dark" ? theme.palette.grey[900] : undefined,
          opacity: 0.9,
          //backdropFilter: "blur(10px)", // TODO can get this to work because of stacking context?
        })}
        position="fixed"
      >
        <Toolbar>
          <IconButton
            color="inherit"
            aria-label="toggle sidebar"
            onClick={() => {
              setSidebarOpen(!sidebarOpen);
              if (isSmall) setRightSidebarOpen(false);
            }}
            edge="start"
            sx={{ mr: { xs: 0.5, sm: 3 } }}
          >
            <MenuIcon />
          </IconButton>

          <img
            src="/android-chrome-192x192.png"
            alt="logo"
            width="30"
            height="30"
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
            {isSmall ? "EB" : "Envelope Budget"}
            {import.meta.env.MODE === "development" && (
              <>
                {!isSmall && " - Development "}
                <DeveloperMode sx={{ ml: isSmall ? 0.5 : 0 }} />
              </>
            )}
            <Typography
              variant="caption"
              sx={{
                textAlign: "center",
                p: { xs: 0.5, sm: 1 },
                opacity: 0.7,
                mt: "auto",
              }}
            >
              v{packageInfo.version}
            </Typography>
          </Typography>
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
            <Tooltip title="Toggle Envelope Sidebar" enterDelay={750}>
              <IconButton
                color="inherit"
                aria-label="toggle-right-sidebar"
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
      <AccountMenu
        anchorEl={anchorEl}
        setAnchorEl={setAnchorEl}
        setDarkMode={setDarkMode}
        darkMode={darkMode}
      />
    </>
  );
}

export default TopBar;
