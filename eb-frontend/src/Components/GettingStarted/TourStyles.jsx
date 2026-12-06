// The getting-started tour's popover (tour.js, popoverClass "app-tour") in
// the app's theme: a Paper's colours, font and shadow, the accent on its main
// button, so it follows light and dark and the user's colours. Also the
// look of a waiting stop ("Your turn", its element pulsing, a tick when it's
// done) and of a stop's choices, and the popover stepping aside while a
// dialog is open. Mounted once in MainLayout, inside its ThemeProvider and
// the main route; the theme has no CSS variables, so the colours are read
// from theme.palette here. It also hands tour.js the main loader's setup
// progress, which waiting stops check.
import { GlobalStyles } from "@mui/material";
import { alpha, getOverlayAlpha, keyframes, lighten } from "@mui/material/styles";
import { useEffect } from "react";
import { useRouteLoaderData } from "react-router";
import { routeIds } from "../../Routes/routes";
import { setTourProgress } from "./tour";

const ELEVATION = 8;

// A waiting stop's element: its outline fades out and back
const pulse = keyframes`50% { outline-color: transparent; }`;
// The tick that replaces "Your turn"'s dot (driver.js draws it as two
// borders, turned 45°)
const tickPops = keyframes`
  from { transform: rotate(45deg) scale(0); }
  70% { transform: rotate(45deg) scale(1.4); }
  to { transform: rotate(45deg) scale(1); }
`;
const NO_MOTION = "@media (prefers-reduced-motion: reduce)";

const styles = (theme) => {
  // A dark Paper is lightened by its elevation (a white overlay); as one solid
  // colour, so the arrow, a border, matches it
  const paper =
    theme.palette.mode === "dark"
      ? lighten(theme.palette.background.paper, Number(getOverlayAlpha(ELEVATION)))
      : theme.palette.background.paper;
  const dark = theme.palette.mode === "dark";
  const accent = theme.palette.primary.main;
  const success = dark ? theme.palette.success.light : theme.palette.success.dark;
  const popover = ".driver-popover.app-tour";
  // Next, Done, and a stop's main choice (its last)
  const mainButton = [
    `${popover} .driver-popover-footer .driver-popover-next-btn`,
    `${popover} .driver-popover-footer .app-tour-choice:last-child`,
  ];
  return {
    [popover]: {
      backgroundColor: paper,
      color: theme.palette.text.primary,
      fontFamily: theme.typography.fontFamily,
      borderRadius: theme.shape.borderRadius * 2,
      boxShadow: theme.shadows[ELEVATION],
      border: `1px solid ${theme.palette.divider}`,
      padding: theme.spacing(2),
      // driver.js's "instruction", our "Your turn" label
      "--driver-instruction-padding": "2px 10px",
      "--driver-instruction-radius": "999px",
      "--driver-instruction-background": alpha(accent, dark ? 0.24 : 0.12),
      "--driver-instruction-color": dark ? theme.palette.primary.light : accent,
      "--driver-instruction-indicator-color": dark ? theme.palette.primary.light : accent,
      "--driver-instruction-done-background": alpha(theme.palette.success.main, dark ? 0.24 : 0.15),
      "--driver-instruction-done-color": success,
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
    [mainButton.join(", ")]: {
      backgroundColor: theme.palette.primary.main,
      color: theme.palette.primary.contrastText,
    },
    [mainButton.map((button) => `${button}:hover`).join(", ")]: {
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

    // A waiting stop: "Your turn" is a small label with a pulsing dot (driver.js's
    // own pulse, none with reduced motion) before it, under the text; when
    // the stop is done it turns green and the dot a tick
    [`${popover} .driver-popover-instruction`]: {
      ...theme.typography.caption,
      fontWeight: theme.typography.fontWeightBold,
      display: "inline-flex",
      alignItems: "center",
      gap: theme.spacing(0.75),
      marginTop: theme.spacing(1.5),
    },
    [`${popover} .driver-popover-instruction-indicator`]: { order: -1, marginTop: 0 },
    [`${popover}.driver-popover-instruction-done .driver-popover-instruction-indicator`]: {
      animation: `${tickPops} 300ms ease-out`,
      [NO_MOTION]: { animation: "none" },
    },
    // Skip this bit: quieter than Next, and gone once the stop is done
    [`${popover} .driver-popover-footer .app-tour-skip`]: { color: theme.palette.text.secondary },
    [`${popover}.driver-popover-instruction-done .app-tour-skip`]: { visibility: "hidden" },
    // The element the user works in: an outline in the accent that pulses
    // (it stays put with reduced motion), green once the stop is done
    [`body:has(${popover}.app-tour-your-turn) .driver-active-element`]: {
      outline: `2px solid ${accent}`,
      outlineOffset: 2,
      animation: `${pulse} 1.6s ease-in-out infinite`,
      [NO_MOTION]: { animation: "none" },
    },
    [`body:has(${popover}.app-tour-your-turn.driver-popover-instruction-done) .driver-active-element`]: {
      outlineColor: theme.palette.success.main,
      animation: "none",
    },

    // Choices replace Next: they wrap when they don't fit on one line
    [`${popover}.app-tour-choosing .driver-popover-navigation-btns`]: {
      flexWrap: "wrap",
      rowGap: theme.spacing(0.5),
    },

    // MUI's dialogs and their popups open above the tour's overlay (tour.js:
    // driver.js's `allowedElements`); the popover steps aside while a dialog
    // is open, so it doesn't cover it, and comes back when it closes
    [`body:has(.MuiDialog-root:not(.MuiModal-hidden)) ${popover}`]: { visibility: "hidden" },
  };
};

export default function TourStyles() {
  // Every save and SSE burst reads it again, and a waiting stop checks it
  const { setupProgress } = useRouteLoaderData(routeIds.main) ?? {};
  useEffect(() => setTourProgress(setupProgress ?? null), [setupProgress]);
  return <GlobalStyles styles={styles} />;
}
