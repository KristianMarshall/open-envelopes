import {
  Box,
  CircularProgress,
  CssBaseline,
  ThemeProvider,
} from "@mui/material";
import appTheme from "../../Theme/MainTheme";

/**
 * The first load's spinner (the routes' HydrateFallback). It shows before
 * MainLayout, so it has its own ThemeProvider with the app's theme, which
 * reads the saved light or dark choice too.
 */
const LoadingSpinner = () => {
  return (
    <ThemeProvider theme={appTheme} noSsr>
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
