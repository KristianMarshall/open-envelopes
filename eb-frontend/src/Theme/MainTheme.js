import { createTheme, darken, getContrastRatio, lighten } from "@mui/material/styles";
import {
  blue,
  blueGrey,
  brown,
  cyan,
  deepOrange,
  deepPurple,
  green,
  grey,
  indigo,
  lightGreen,
  pink,
  purple,
  red,
  teal,
} from "@mui/material/colors";
import { HEX_COLOUR, readableAccent } from "./accentColour";
import { ICON_COLOURS, tintedLogo } from "./logoColours";

// The top bar's height from 600px wide, where panels dock beside the page
const DOCKED_TOP = 64;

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
    // assistant's drawer) take the palette's background.sidebar (below), and
    // start below the top bar (64px: they dock from 600px wide) rather than
    // behind it, where its see-through colour showed their edge
    MuiDrawer: {
      styleOverrides: {
        docked: ({ theme }) => ({
          "& .MuiDrawer-paper": {
            backgroundColor: (theme.vars || theme).palette.background.sidebar,
            top: DOCKED_TOP,
            height: `calc(100% - ${DOCKED_TOP}px)`,
          },
        }),
      },
    },
    MuiCssBaseline: {
      styleOverrides: {
        // The charts and pivot panels' section headings (Fields, Rows, ...)
        // sit in a native <button> that MUI X gives no colour, so it keeps the
        // browser's button text colour: black on the dark theme
        ".MuiDataGrid-collapsibleTrigger": { color: "inherit" },
      },
    },
  },
};

// The colours a user can choose (Settings > Display and updates, saved per
// user; plan: docs/features/user-theming.md). Money, chart, error and warning
// colours are never among them: they carry meaning.
//
// An accent is a Material UI colour set and the shade used on white (light
// scheme), each at least 4.5:1 against white so it reads as link and button
// text; the dark scheme takes the set's 200 shade, as Material UI's own blue
// does. Green 800 is the default (Open Envelopes' colour); a user who never
// chose has null saved and gets it.
export const ACCENTS = [
  { name: "blue", label: "Blue", colours: blue, shade: 700 },
  { name: "teal", label: "Teal", colours: teal, shade: 700 },
  { name: "purple", label: "Purple", colours: purple, shade: 700 },
  { name: "green", label: "Green", colours: green, shade: 800 },
  { name: "orange", label: "Orange", colours: deepOrange, shade: 900 },
  { name: "pink", label: "Pink", colours: pink, shade: 700 },
  { name: "indigo", label: "Indigo", colours: indigo, shade: 700 },
  { name: "violet", label: "Deep purple", colours: deepPurple, shade: 600 },
  { name: "red", label: "Red", colours: red, shade: 700 },
  { name: "cyan", label: "Cyan", colours: cyan, shade: 800 },
  { name: "lime", label: "Light green", colours: lightGreen, shade: 900 },
  { name: "brown", label: "Brown", colours: brown, shade: 600 },
  { name: "slate", label: "Blue grey", colours: blueGrey, shade: 700 },
];

export const DEFAULT_CHOICES = { accent: "green", panels: "neutral", darkTopBar: "grey" };


// Text on a colour, by Material UI's own rule (contrastThreshold 3)
const textOn = (colour) =>
  getContrastRatio(colour, "#fff") >= 3 ? "#fff" : "rgba(0, 0, 0, 0.87)";

// The primary colour of each scheme for an accent's name or a custom colour.
// Material UI works out light, dark and contrastText where they're left out.
function accentColours(accent) {
  const set = ACCENTS.find((entry) => entry.name === accent);
  if (set) {
    const { colours, shade } = set;
    return {
      light: { main: colours[shade], light: colours[400], dark: colours[Math.min(shade + 100, 900)] },
      dark: { main: colours[200], light: colours[50], dark: colours[400] },
    };
  }
  // A custom colour: itself on white (darkened if it would be too light; the
  // picker saves the darkened colour already), half way to white on the dark
  // page (blue 700 comes out close to blue 200 this way)
  const main = readableAccent(accent);
  return { light: { main }, dark: { main: lighten(main, 0.5) } };
}

// A stored choice that isn't valid (an older app, a hand-edited row) falls
// back to the default rather than breaking the app
function validChoices(choices = {}) {
  const accent =
    ACCENTS.some((entry) => entry.name === choices.accent) ||
    (typeof choices.accent === "string" && HEX_COLOUR.test(choices.accent))
      ? choices.accent
      : DEFAULT_CHOICES.accent;
  return {
    accent,
    panels: choices.panels === "tinted" ? "tinted" : "neutral",
    darkTopBar: choices.darkTopBar === "accent" ? "accent" : "grey",
  };
}

/**
 * The app's theme for a user's colour choices (`{ accent, panels, darkTopBar }`,
 * any of them missing or null for the default). Wrap with
 * `<ThemeProvider theme={makeAppTheme(choices)} noSsr>`.
 *
 * Light and dark schemes: Material UI follows the device's setting until the
 * user picks one (Settings > Display or the account menu), and keeps that
 * choice in localStorage. Three palette entries are our own:
 * - `background.sidebar`, the panels docked beside the page: a shade off the
 *   page's colour so they don't blend into it (a light cool grey on white; a
 *   step lighter than the dark page's #121212, as Material UI's raised
 *   surfaces are), or with "tinted" a faint wash of the accent.
 * - `topBar`, the top bar: the accent in the light scheme; grey in the dark
 *   one, or with "accent" the accent's light-scheme shade.
 * - `logo`, the colours of the logo inside the app (Components/AppLogo): shades
 *   of the accent, the app icon's own green for the default one.
 */
export function makeAppTheme(choices) {
  const { accent, panels, darkTopBar } = validChoices(choices);
  const primary = accentColours(accent);
  const tinted = panels === "tinted";
  const logo = accent === DEFAULT_CHOICES.accent ? ICON_COLOURS : tintedLogo(primary.light.main);
  const darkBar = darkTopBar === "accent" ? primary.light.main : grey[900];

  return createTheme({
    colorSchemes: {
      light: {
        palette: {
          primary: primary.light,
          background: { sidebar: tinted ? lighten(primary.light.main, 0.94) : "#f5f6f8" },
          topBar: { main: primary.light.main, contrastText: textOn(primary.light.main) },
          logo,
        },
      },
      dark: {
        palette: {
          primary: primary.dark,
          background: { sidebar: tinted ? darken(primary.dark.main, 0.82) : "#1e1e1e" },
          topBar: { main: darkBar, contrastText: textOn(darkBar) },
          logo,
        },
      },
    },
    ...mainTheme,
  });
}

// Today's colours, for what shows before anyone is known (the passkey link
// page) and as the start-up default
const appTheme = makeAppTheme();

export default appTheme;
