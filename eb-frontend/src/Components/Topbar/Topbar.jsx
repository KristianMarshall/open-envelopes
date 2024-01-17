import {
  Brightness4,
  Brightness7,
  DeveloperMode,
  ExpandLess,
  Menu,
} from "@mui/icons-material";
import {
  AppBar,
  IconButton,
  Toolbar,
  Tooltip,
  Typography,
} from "@mui/material";
import { useLocation } from "react-router-dom";
import { useContext } from "react";
import { RightSidebarContext } from "../../Context";
import { routes } from "../../Routes/routes";

function TopBar({ setSidebarOpen, sidebarOpen, darkMode, setDarkMode }) {
  const location = useLocation();

  const { rightSidebarOpen, setRightSidebarOpen } =
    useContext(RightSidebarContext);

  return (
    <AppBar
      sx={(theme) => ({ zIndex: theme.zIndex.drawer + 5 })}
      position="fixed"
    >
      <Toolbar>
        <IconButton
          color="inherit"
          aria-label="toggle sidebar"
          onClick={() => setSidebarOpen(!sidebarOpen)}
          edge="start"
          sx={{
            marginRight: 3,
          }}
        >
          <Menu />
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
        {[routes.Dashboard, routes.Transactions, routes.catTran].includes(
          location.pathname
        ) && (
          <Tooltip title="Toggle Envelope Sidebar" enterDelay={750}>
            <IconButton
              color="inherit"
              aria-label="toggle-right-sidebar"
              onClick={() => setRightSidebarOpen(!rightSidebarOpen)}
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
  );
}

export default TopBar;
