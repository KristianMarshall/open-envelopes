import { Outlet, useLoaderData } from "react-router-dom";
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
import { Suspense, useEffect, useMemo, useState } from "react";
import { Container } from "@mui/system";
import { StateContext } from "../Context";
import mainTheme from "../Theme/MainTheme";
import { Login } from "../Pages/Login";

//TODO: add titles like this https://stackoverflow.com/questions/70655186/is-it-possible-to-use-multiple-outlets-in-a-component-in-react-router-v6

export default function MainLayout() {
  const { userError } = useLoaderData();
  const prefersDarkMode = useMediaQuery("(prefers-color-scheme: dark)");
  const [darkMode, setDarkMode] = useState(prefersDarkMode);
  const [snackbar, setSnackbar] = useState(null);

  const theme = useMemo(
    () =>
      createTheme({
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
  const [loginOpen, setLoginOpen] = useState(userError ? true : false);

  useEffect(() => {
    setSidebarOpen(isLarger);
  }, [isLarger]);

  return (
    <LocalizationProvider dateAdapter={AdapterLuxon} adapterLocale="en-gb">
      <ThemeProvider theme={theme}>
        <StateContext.Provider
          value={{
            rightSidebarOpen,
            setRightSidebarOpen,
            setSnackbar,
            setLoginOpen,
          }}
        >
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
                <Suspense fallback={<div>Loading...</div>}>
                  <Outlet />
                </Suspense>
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
          <Login open={loginOpen} setOpen={setLoginOpen} />
        </StateContext.Provider>
      </ThemeProvider>
    </LocalizationProvider>
  );
}
