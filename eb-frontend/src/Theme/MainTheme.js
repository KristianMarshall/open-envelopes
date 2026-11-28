import { createTheme } from "@mui/material";

const mainTheme = {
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
  components: {
    // Panels docked beside the page (the sidebar, the Accounts panel, the
    // assistant's drawer) are a shade off the page's colour, so they don't
    // blend into it: a light cool grey on white, and a step lighter than the
    // dark page (#121212), as Material UI's raised surfaces are
    MuiDrawer: {
      styleOverrides: {
        docked: ({ theme }) => ({
          "& .MuiDrawer-paper": { backgroundColor: "#f5f6f8" },
          ...theme.applyStyles("dark", {
            "& .MuiDrawer-paper": { backgroundColor: "#1e1e1e" },
          }),
        }),
      },
    },
    MuiCssBaseline: {
      styleOverrides: {
        // The charts and pivot panels' section headings (Fields, Rows, ...)
        // sit in a native <button> that MUI X gives no colour, so it keeps the
        // browser's button text colour: black on the dark theme
        ".MuiDataGrid-collapsibleTrigger": { color: "inherit" },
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

// Light and dark schemes: Material UI follows the device's setting until the
// user picks one (Settings > Display or the account menu), and keeps that
// choice in localStorage. Wrap with `<ThemeProvider theme={appTheme} noSsr>`.
const appTheme = createTheme({
  colorSchemes: { light: true, dark: true },
  ...mainTheme,
});

export default appTheme;
