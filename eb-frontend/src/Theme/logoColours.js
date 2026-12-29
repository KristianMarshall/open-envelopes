// The colours of the logo inside the app (Components/AppLogo), tinted with the
// user's accent. The app icon's own green, below, comes from the website
// repository's design/logo-colours.py and is for the default accent.
import { darken, lighten } from "@mui/material/styles";

/** The app icon's colours; `dark` is the bill's print and the icon's background */
export const ICON_COLOURS = {
  envelope: "#D7F0E0",
  flap: "#A8CDB6",
  fold: "#93BBA3",
  dark: "#2A5240",
  bill: "#EAF8EF",
};

/** The same shades of another colour (an accent's light-scheme shade) */
export const tintedLogo = (colour) => ({
  envelope: lighten(colour, 0.83),
  flap: lighten(colour, 0.58),
  fold: lighten(colour, 0.48),
  dark: darken(colour, 0.45),
  bill: lighten(colour, 0.92),
});
