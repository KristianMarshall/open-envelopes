import { useMemo } from "react";
import {
  Box,
  CircularProgress,
  CssBaseline,
  ThemeProvider,
  createTheme,
  useMediaQuery,
} from "@mui/material";

/**
 * The first load's spinner (the routes' HydrateFallback). It shows before
 * MainLayout sets up the app's theme, so it makes its own from the device's
 * light or dark setting, which is also the mode the app starts in.
 */
const LoadingSpinner = () => {
  const prefersDarkMode = useMediaQuery("(prefers-color-scheme: dark)");
  const theme = useMemo(
    () => createTheme({ palette: { mode: prefersDarkMode ? "dark" : "light" } }),
    [prefersDarkMode],
  );

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box
        sx={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          height: "90vh",
        }}
      >
        <CircularProgress size="5rem" />
      </Box>
    </ThemeProvider>
  );
};

export default LoadingSpinner;
