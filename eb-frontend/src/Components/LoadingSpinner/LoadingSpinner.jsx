import { Box, CircularProgress } from "@mui/material";
import BrowserThemeProvider from "../../Theme/BrowserThemeProvider";

/**
 * The first load's spinner (the routes' HydrateFallback). It shows before
 * MainLayout, so it has its own theme (BrowserThemeProvider).
 */
const LoadingSpinner = () => {
  return (
    <BrowserThemeProvider>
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
    </BrowserThemeProvider>
  );
};

export default LoadingSpinner;
