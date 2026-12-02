import { ThemeProvider } from "@mui/material";
import { useState } from "react";
import { makeAppTheme } from "./MainTheme";
import { readChoicesCopy } from "./themeChoices";
import AppCssBaseline from "./AppCssBaseline";

/**
 * The app's theme in the colours this browser last showed (and its saved
 * light or dark choice), for what shows without MainLayout, which holds the
 * user's theme: the first load's spinner and an error on a top-level route
 * (the "Can't reach the server" screen on opening the app).
 */
export default function BrowserThemeProvider({ children }) {
  const [theme] = useState(() => makeAppTheme(readChoicesCopy()));
  return (
    <ThemeProvider theme={theme} noSsr>
      <AppCssBaseline />
      {children}
    </ThemeProvider>
  );
}
