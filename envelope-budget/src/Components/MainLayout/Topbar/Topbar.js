import { Menu } from "@mui/icons-material";
import { AppBar, IconButton, Toolbar, Typography } from "@mui/material";

function TopBar({ setSidebarOpen, sidebarOpen }) {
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
        <Typography variant="h6" noWrap component="div">
          Envelope Budget
        </Typography>
      </Toolbar>
    </AppBar>
  );
}

export default TopBar;
