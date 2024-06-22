import { ThemeProvider, useMediaQuery } from "@mui/system";
import { useMemo, useState } from "react";
import mainTheme from "./Theme/MainTheme";
import { createBrowserRouter, RouterProvider } from "react-router-dom";

import { mainRoutes } from "./Routes";
import LoadingSpinner from "./Components/LoadingSpinner/LoadingSpinner";
import useConnectSSEvents from "./Hooks/useConnectSSEvents";
import { StateProvider } from "./Components/StateProvider";
import { CssBaseline, createTheme } from "@mui/material";

const router = createBrowserRouter(mainRoutes);

export default function App() {
  const eventCallbacks = useConnectSSEvents();
  const prefersDarkMode = useMediaQuery("(prefers-color-scheme: dark)");
  const [darkMode, setDarkMode] = useState(prefersDarkMode);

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

  return (
    <StateProvider
      initialState={{
        sidebar: {
          open: isLarger,
        },
        rightSidebar: {
          open: isLarger,
        },
        dashboard: {},
        transactions: {},
        catTransfer: {},
        categories: {},
        history: [],
        theme: {
          darkMode,
          setDarkMode, //TODO find a better way to handle this
        },
        eventCallbacks,
      }}
    >
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <RouterProvider router={router} fallbackElement={<LoadingSpinner />} />
      </ThemeProvider>
    </StateProvider>
  );
}
