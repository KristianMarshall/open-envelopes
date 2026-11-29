// Material UI's CssBaseline plus the page's CSS color-scheme from the light or
// dark mode the app shows, so the browser draws its own scroll bars (and form
// controls) to match. CssBaseline's own `enableColorScheme` follows the
// system's setting rather than the mode chosen in the app, since the theme
// has no CSS variables (Theme/MainTheme.js). Rendered inside each
// ThemeProvider: MainLayout, LoadingSpinner and PasskeyLink.
import { CssBaseline, GlobalStyles } from "@mui/material";

const colorScheme = (theme) => ({ html: { colorScheme: theme.palette.mode } });

export default function AppCssBaseline() {
  return (
    <>
      <CssBaseline />
      <GlobalStyles styles={colorScheme} />
    </>
  );
}
