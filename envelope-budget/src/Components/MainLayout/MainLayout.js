import { Outlet } from "react-router-dom";
import Sidebar from "./Sidebar";
import { DrawerHeader } from "./Sidebar";
import { Box, CssBaseline, createTheme, ThemeProvider } from "@mui/material";

const mainTheme = createTheme({
  palette: {
    mode: "dark",
  },
});

export default function MainLayout() {
  return (
    <ThemeProvider theme={mainTheme}>
      <CssBaseline />
      <Box sx={{ display: "flex", maxWidth: "100vw" }}>
        <Sidebar />
        <Box component="main" sx={{ flexGrow: 1, p: 3 }}>
          <DrawerHeader />
          <Outlet />
        </Box>
      </Box>
    </ThemeProvider>
  );
}
