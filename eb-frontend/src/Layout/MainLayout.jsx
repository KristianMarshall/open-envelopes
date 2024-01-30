import { Outlet } from "react-router-dom";
import {
  Box,
  CssBaseline,
  createTheme,
  ThemeProvider,
  Toolbar,
  useMediaQuery,
  Snackbar,
  Alert,
} from "@mui/material";
import { LocalizationProvider } from "@mui/x-date-pickers";
import { AdapterLuxon } from "@mui/x-date-pickers/AdapterLuxon";
import TopBar from "../Components/Topbar/Topbar";
import Sidebar from "../Components/Sidebar/Sidebar";
import { useEffect, useMemo, useState } from "react";
import { Container } from "@mui/system";
import { RightSidebarContext, SnackBarContext } from "../Context";

const mainTheme = {
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          //TODO: need to clean up scrollbar look and fix for mobile
          scrollbarColor: "#6b6b6b #2b2b2b",
          "&::-webkit-scrollbar, & *::-webkit-scrollbar": {
            backgroundColor: "#2b2b2b",
            width: 12,
            height: 12,
          },
          "&::-webkit-scrollbar-thumb, & *::-webkit-scrollbar-thumb": {
            borderRadius: 8,
            backgroundColor: "#6b6b6b",
            minHeight: 24,
            border: "3px solid #2b2b2b",
          },
          "&::-webkit-scrollbar-thumb:focus, & *::-webkit-scrollbar-thumb:focus":
            {
              backgroundColor: "#959595",
            },
          "&::-webkit-scrollbar-thumb:active, & *::-webkit-scrollbar-thumb:active":
            {
              backgroundColor: "#959595",
            },
          "&::-webkit-scrollbar-thumb:hover, & *::-webkit-scrollbar-thumb:hover":
            {
              backgroundColor: "#959595",
            },
          "&::-webkit-scrollbar-corner, & *::-webkit-scrollbar-corner": {
            backgroundColor: "#2b2b2b",
          },
        },
      },
    },
  },
};

//TODO: add titles like this https://stackoverflow.com/questions/70655186/is-it-possible-to-use-multiple-outlets-in-a-component-in-react-router-v6

export default function MainLayout() {
  const prefersDarkMode = useMediaQuery("(prefers-color-scheme: dark)");
  const [darkMode, setDarkMode] = useState(prefersDarkMode);
  const [snackbar, setSnackbar] = useState(null);

  const theme = useMemo(
    () =>
      createTheme({
        breakpoints: {
          values: {
            xs: 0,
            sm: 600,
            md: 900,
            lg: 1200,
            bg: 1050,
            xl: 1536,
          },
        },
        palette: {
          mode: darkMode ? "dark" : "light",
        },
        ...mainTheme,
      }),
    [darkMode]
  );

  const isLarger = useMediaQuery(theme.breakpoints.up("lg"));
  const [sidebarOpen, setSidebarOpen] = useState(isLarger);
  const [rightSidebarOpen, setRightSidebarOpen] = useState(isLarger);

  useEffect(() => {
    setSidebarOpen(isLarger);
  }, [isLarger]);

  return (
    <LocalizationProvider dateAdapter={AdapterLuxon} adapterLocale="en-gb">
      <ThemeProvider theme={theme}>
        <RightSidebarContext.Provider
          value={{ rightSidebarOpen, setRightSidebarOpen }}
        >
          <SnackBarContext.Provider value={{ setSnackbar }}>
            <CssBaseline />
            <Box sx={{ display: "flex", width: "100%" }}>
              <TopBar
                sidebarOpen={sidebarOpen}
                setSidebarOpen={setSidebarOpen}
                darkMode={darkMode}
                setDarkMode={setDarkMode}
              />
              <Sidebar
                sidebarOpen={sidebarOpen}
                setSidebarOpen={setSidebarOpen}
              />
              <Box
                component="main"
                sx={{ flexGrow: 1, px: { xs: 2, sm: 3 }, overflow: "auto" }}
              >
                <Container maxWidth="xl" disableGutters>
                  <Toolbar />
                  <Outlet />
                </Container>
              </Box>
            </Box>
            {!!snackbar && (
              <Snackbar
                open
                anchorOrigin={{ vertical: "top", horizontal: "center" }}
                onClose={() => setSnackbar(null)}
                autoHideDuration={6000}
              >
                <Alert {...snackbar} onClose={() => setSnackbar(null)} />
              </Snackbar>
            )}
          </SnackBarContext.Provider>
        </RightSidebarContext.Provider>
      </ThemeProvider>
    </LocalizationProvider>
  );
}
