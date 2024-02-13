import {
  AccountCircle,
  Brightness4,
  Brightness7,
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
import { useLocation } from "react-router-dom";
import { useContext, useState } from "react";
import { RightSidebarContext } from "../../Context";
import { routes } from "../../Routes/routes";
import { useTheme } from "@mui/system";
import AccountMenu from "./AccountMenu";

function TopBar({ setSidebarOpen, sidebarOpen, darkMode, setDarkMode }) {
  const location = useLocation();
  const theme = useTheme();
  const isBig = useMediaQuery(theme.breakpoints.up("bg"));
  const isSmall = useMediaQuery(theme.breakpoints.down("sm"));

  const [anchorEl, setAnchorEl] = useState(null);
  const { rightSidebarOpen, setRightSidebarOpen } =
    useContext(RightSidebarContext);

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
            sx={{
              marginRight: 3,
            }}
          >
            <MenuIcon />
          </IconButton>

          <img
            src="/android-chrome-192x192.png"
            alt="logo"
            width="30"
            height="30"
            style={{ margin: ".5rem", marginBottom: "1rem" }}
          />

          <Typography variant="h6" noWrap component="div" sx={{ flexGrow: 1 }}>
            Envelope Budget
            {import.meta.env.MODE === "development" && (
              <>
                {" - Development "}
                <DeveloperMode />
              </>
            )}
          </Typography>
          <IconButton
            color="inherit"
            aria-label="account of current user"
            onClick={(e) => setAnchorEl(e.currentTarget)}
          >
            <AccountCircle />
          </IconButton>
          <Tooltip
            title={`Toggle ${darkMode ? "Light" : "Dark"} Mode`}
            enterDelay={750}
          >
            <IconButton
              color="inherit"
              aria-label="toggle dark mode"
              onClick={() => setDarkMode(!darkMode)}
            >
              {!darkMode ? <Brightness4 /> : <Brightness7 />}
            </IconButton>
          </Tooltip>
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
      <AccountMenu anchorEl={anchorEl} setAnchorEl={setAnchorEl} />
    </>
  );
}

export default TopBar;
