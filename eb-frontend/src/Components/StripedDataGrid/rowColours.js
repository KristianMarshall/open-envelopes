// The row colours of StripedDataGrid, as two layers so any combination looks
// right without a rule per pair:
// - a tint, what the row is (new, pending, a group heading): the row's
//   `background-color`, from `--row-tint`;
// - a shade on top, the stripe, hover or a selected row: a see-through
//   `background-image` from `--row-shade`, so hover shows over whatever tint
//   is under it. Plain rows are shaded in the accent colour; tinted rows in
//   black (white in dark mode), since the accent over a tint muddies it (blue
//   over orange is grey).
// A page says what its rows are with `getRowTint(row)` on StripedDataGrid,
// returning a key of ROW_TINTS (Transactions: pending; the Dashboard and
// Budget Config: their headings). A new kind of row is a line in ROW_TINTS.
import { alpha } from "@mui/material";
import { gridClasses } from "#mui-x/dataGrid";

const TINT_OPACITY = 0.2;

// Each tint's background, and any text style that goes with it
export const ROW_TINTS = {
  success: (theme) => ({
    "--row-tint": alpha(theme.palette.success.main, TINT_OPACITY),
  }),
  warning: (theme) => ({
    "--row-tint": alpha(theme.palette.warning.main, TINT_OPACITY),
  }),
  heading: (theme) => ({
    "--row-tint": theme.palette.grey[theme.palette.mode === "dark" ? 900 : 100],
    fontWeight: theme.typography.fontWeightBold,
    fontSize: theme.typography.htmlFontSize,
  }),
};

// The shades' opacities: a stripe on every other row, then hover and
// selected, which replace the stripe. Accent on plain rows, neutral on tinted
const ACCENT_SHADES = { stripe: 0.1, hover: 0.2, selected: 0.25, selectedHover: 0.32 };
const NEUTRAL_SHADES = { stripe: 0.04, hover: 0.12, selected: 0.16, selectedHover: 0.22 };

// The classes of a row: `index` is its place on the page (from 0; the 1st,
// 3rd, ... rows are striped) and `tint` a key of ROW_TINTS or nothing
export const rowClassName = (index, tint) => {
  const classes = [];
  if (index % 2 === 0) classes.push("stripe");
  if (tint && ROW_TINTS[tint]) classes.push("tinted", `tint-${tint}`);
  return classes.join(" ");
};

// The styles for the grid's root. The shades are for the rows of the grid's
// body: the pinned rows (the Portfolio's total, Transactions' just added) keep
// MUI's own opaque background, since rows scroll behind them, with their tint
// over it. Rows being edited keep MUI's edit background on
// their cells, with the tint and shade around them.
export const rowColourStyles = (theme) => {
  const row = `& .${gridClasses.virtualScrollerRenderZone} .${gridClasses.row}`;
  // Each kind of row says its four shades; the states below pick one
  const shades = (colour, opacities) =>
    Object.fromEntries(
      Object.entries(opacities).map(([state, opacity]) => [
        `--shade-${state}`,
        alpha(colour, opacity),
      ]),
    );
  const neutral =
    theme.palette.mode === "dark"
      ? theme.palette.common.white
      : theme.palette.common.black;
  const tints = Object.fromEntries(
    Object.entries(ROW_TINTS).map(([name, tint]) => [
      `${row}.tint-${name}`,
      tint(theme),
    ]),
  );
  // A pinned row, and a pinned column's cell in any row, is opaque: the same
  // layers go over MUI's background
  const layers =
    "linear-gradient(var(--row-shade, transparent), var(--row-shade, transparent)), " +
    "linear-gradient(var(--row-tint, transparent), var(--row-tint, transparent))";
  const pinnedRow = `& .${gridClasses.pinnedRows} .${gridClasses.row}`;
  const pinnedCells = [
    gridClasses["cell--pinnedLeft"],
    gridClasses["cell--pinnedRight"],
  ]
    .map((cell) => `& .${gridClasses.row} .${cell}`)
    .join(", ");
  const pinnedStyles = {
    ...Object.fromEntries(
      Object.entries(ROW_TINTS).map(([name, tint]) => [
        `${pinnedRow}.tint-${name}`,
        { ...tint(theme), backgroundImage: layers },
      ]),
    ),
    [pinnedCells]: { backgroundImage: layers },
  };
  return {
    // The defaults only here, the least specific rule, so every rule below
    // overrides them
    [row]: {
      "--row-tint": "transparent",
      "--row-shade": "transparent",
      ...shades(theme.palette.primary.main, ACCENT_SHADES),
    },
    [`${row}.tinted`]: shades(neutral, NEUTRAL_SHADES),
    // The layers, also on hover and selected, where MUI sets an opaque colour
    // of its own; no variables here, as these selectors are more specific
    [[
      row,
      `${row}:hover`,
      `${row}.Mui-hovered`,
      `${row}.Mui-selected`,
      `${row}.Mui-selected:hover`,
    ].join(", ")]: {
      backgroundColor: "var(--row-tint)",
      backgroundImage: "linear-gradient(var(--row-shade), var(--row-shade))",
    },
    [`${row}.stripe`]: { "--row-shade": "var(--shade-stripe)" },
    [`${row}.Mui-selected`]: { "--row-shade": "var(--shade-selected)" },
    // Touch screens have no hover; a tap would leave the row shaded
    "@media (hover: hover)": {
      [`${row}:hover, ${row}.Mui-hovered`]: {
        "--row-shade": "var(--shade-hover)",
      },
      [`${row}.Mui-selected:hover`]: {
        "--row-shade": "var(--shade-selectedHover)",
      },
    },
    ...tints,
    ...pinnedStyles,
  };
};
