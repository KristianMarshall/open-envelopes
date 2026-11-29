import {
  Box,
  CircularProgress,
  ThemeProvider,
} from "@mui/material";
import { useState } from "react";
import { makeAppTheme } from "../../Theme/MainTheme";
import { readChoicesCopy } from "../../Theme/themeChoices";
import AppCssBaseline from "../../Theme/AppCssBaseline";

/**
 * The first load's spinner (the routes' HydrateFallback). It shows before
 * MainLayout, so it has its own ThemeProvider with the app's theme in the
 * colours this browser last showed, which reads the saved light or dark
 * choice too.
 */
const LoadingSpinner = () => {
  const [theme] = useState(() => makeAppTheme(readChoicesCopy()));
  return (
    <ThemeProvider theme={theme} noSsr>
      <AppCssBaseline />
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
