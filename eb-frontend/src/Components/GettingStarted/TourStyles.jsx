// The getting-started tour's popover (tour.js, popoverClass "app-tour") in
// the app's theme: a Paper's colours, font and shadow, the accent on its main
// button, so it follows light and dark and the user's colours. Mounted once
// in MainLayout, inside its ThemeProvider; the theme has no CSS variables, so
// the colours are read from theme.palette here.
import { GlobalStyles } from "@mui/material";
import { getOverlayAlpha, lighten } from "@mui/material/styles";

const ELEVATION = 8;

const styles = (theme) => {
  // A dark Paper is lightened by its elevation (a white overlay); as one solid
  // colour, so the arrow, a border, matches it
  const paper =
    theme.palette.mode === "dark"
      ? lighten(theme.palette.background.paper, Number(getOverlayAlpha(ELEVATION)))
      : theme.palette.background.paper;
  const popover = ".driver-popover.app-tour";
  return {
    [popover]: {
      backgroundColor: paper,
      color: theme.palette.text.primary,
      fontFamily: theme.typography.fontFamily,
      borderRadius: theme.shape.borderRadius * 2,
      boxShadow: theme.shadows[ELEVATION],
      border: `1px solid ${theme.palette.divider}`,
      padding: theme.spacing(2),
    },
    [`${popover} .driver-popover-title`]: {
      ...theme.typography.subtitle1,
      fontWeight: theme.typography.fontWeightMedium,
      paddingRight: theme.spacing(3),
    },
    [`${popover} .driver-popover-description`]: {
      ...theme.typography.body2,
      color: theme.palette.text.secondary,
    },
    [`${popover} .driver-popover-progress-text`]: {
      ...theme.typography.caption,
      color: theme.palette.text.secondary,
    },
    [`${popover} .driver-popover-footer`]: { marginTop: theme.spacing(2) },
    [`${popover} .driver-popover-footer button`]: {
      ...theme.typography.button,
      textShadow: "none",
      padding: "4px 10px",
      borderRadius: theme.shape.borderRadius,
      border: "none",
      backgroundColor: "transparent",
      color: theme.palette.primary.main,
    },
    [`${popover} .driver-popover-footer button:hover`]: {
      backgroundColor: theme.palette.action.hover,
    },
    [`${popover} .driver-popover-footer .driver-popover-next-btn`]: {
      backgroundColor: theme.palette.primary.main,
      color: theme.palette.primary.contrastText,
    },
    [`${popover} .driver-popover-footer .driver-popover-next-btn:hover`]: {
      backgroundColor: theme.palette.primary.dark,
    },
    [`${popover} button:focus-visible`]: {
      outline: `2px solid ${theme.palette.primary.main}`,
      outlineOffset: 2,
    },
    [`${popover} .driver-popover-close-btn`]: { color: theme.palette.text.secondary },
    [`${popover} .driver-popover-close-btn:hover`]: { color: theme.palette.text.primary },
    // The arrow is a border: the side toward the element in the paper's colour
    [`${popover} .driver-popover-arrow-side-left`]: { borderLeftColor: paper },
    [`${popover} .driver-popover-arrow-side-right`]: { borderRightColor: paper },
    [`${popover} .driver-popover-arrow-side-top`]: { borderTopColor: paper },
    [`${popover} .driver-popover-arrow-side-bottom`]: { borderBottomColor: paper },
  };
};

export default function TourStyles() {
  return <GlobalStyles styles={styles} />;
}
