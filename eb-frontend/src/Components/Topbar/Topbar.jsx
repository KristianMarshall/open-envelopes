import {
  Brightness4,
  Brightness7,
  DeveloperMode,
  Menu,
} from "@mui/icons-material";
import { AppBar, IconButton, Toolbar, Typography } from "@mui/material";

function TopBar({ setSidebarOpen, sidebarOpen, darkMode, setDarkMode }) {
  return (
    <AppBar position="fixed">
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

        <IconButton
          color="inherit"
          aria-label="toggle dark mode"
          onClick={() => setDarkMode(!darkMode)}
        >
          {!darkMode ? <Brightness4 /> : <Brightness7 />}
        </IconButton>
      </Toolbar>
    </AppBar>
  );
}

export default TopBar;
