# Row highlighting in the grids

**Status: shipped** in v2.33.3 (2026-11-30). How it works now: `AGENTS.md`, DataGrid, `StripedDataGrid`.

## The bug

On Transactions, hovering a pending (orange) row either shows nothing or
loses the orange. Every row colour in `StripedDataGrid` sets the same
`background-color`, so whichever selector is more specific wins outright:

| Row | Rule that wins on hover | What you see |
| --- | --- | --- |
| 1st, 3rd, ... (`even`, counted from 0) | `.row.even:hover` (more specific) | hover colour replaces the orange |
| 2nd, 4th, ... (`odd`) | `.row.pending` beats MUI's `.row:hover` (same specificity, ours later) | no hover at all |

New rows (green) and headings (grey) have the same clash. Rows being edited
have their own per-parity cell colours on top, and touch screens reset the
stripe to transparent while "hovered".

## Why it is hard to change

- The colours are five overlapping rules in `StripedDataGrid.jsx`, each a
  full `background-color`, with hand-tuned opacities (`ODD_OPACITY - 0.1`,
  `+ hoverOpacity`) to make them look right together.
- What a row *is* (pending, new, heading) is decided in the shared grid from
  page fields (`transactionPending`, `newRow`, `header`); a TODO there says
  it belongs to the pages.
- A new kind of row (e.g. the suggested transactions idea, or an
  over-budget envelope) would need another rule and another round of
  opacity tuning against the stripe, hover, selected and edit rules.

## The design: a tint and a shade, layered

Two independent layers per row, so any combination looks right without new
rules:

- **Tint** (what the row is): `background-color` from one CSS variable,
  `--row-tint`, transparent by default. A row kind only sets the variable.
- **Shade** (stripe, hover, selected): a translucent overlay drawn on top
  with `background-image: linear-gradient(var(--row-shade), var(--row-shade))`.
  Stripe, hover and selected each set `--row-shade`, so hover always
  darkens or lightens whatever tint is under it.

In `StripedDataGrid`:

```js
"& .MuiDataGrid-row": {
  "--row-tint": "transparent",
  "--row-shade": "transparent",
  backgroundColor: "var(--row-tint)",          // also on :hover/.Mui-selected, over MUI's
  backgroundImage: "linear-gradient(var(--row-shade), var(--row-shade))",
},
"& .MuiDataGrid-row.stripe": { "--row-shade": stripe },
"@media (hover: hover)": { "& .MuiDataGrid-row:hover, & .Mui-hovered": { "--row-shade": hover } },
"& .MuiDataGrid-row.Mui-selected": { "--row-shade": selected },
"& .MuiDataGrid-row.tint-success": { "--row-tint": alpha(success, 0.2) },  // one line per tint
```

Row kinds move to the pages: `StripedDataGrid` takes `getRowTint(row)`,
returning a tint's name (`"success"`, `"warning"`, `"heading"`) or nothing.
It keeps `newRow` itself (every grid that adds rows uses it), Transactions
passes pending, and the Dashboard and Budget Config pass their headings
(which also keep their bold text). The tints and the shades live in one small
module, `Components/StripedDataGrid/rowColours.js` (the palette names and
their opacities, unit-tested for the class a row gets), so a new kind of row
is one line there and a `getRowTint` on its page.

Rows being edited: the cells keep MUI's own edit background and the rules
per parity go; the row's tint and shade show around them. List view cards
get the same tint (they are rows).

## What changes on screen

Hover and stripes look the same on plain rows. Pending, new and heading rows
keep their colour while hovered, with the hover shade on top. Every
screenshot with a striped grid moves by a few pixels' worth of colour, so
they all need a look and a re-record on your machine (`yarn test:update`).

## Tests

- Unit: the class names `rowColours.js` gives a row.
- e2e: one test that hovers a pending row on both parities and checks its
  computed background changed and is still orange-ish (the tint stays,
  the shade is added); the same for a new row.

## Effort

About 2 to 3 hours: the styles, `getRowTint` on four pages, the unit and
e2e tests, and a check of every grid (striped, selected, editing, list view,
dark mode) through the e2e screenshots. I'd do it myself rather than with a
subagent (one file plus small page changes).

## As built

- The tints are `success`, `warning` and `heading` (grey, and the one that
  also sets bold text), keys of `ROW_TINTS` in `rowColours.js`.
- The rules are scoped to the rows of the grid's body
  (`.MuiDataGrid-virtualScrollerRenderZone`), so the Portfolio's pinned
  total row keeps MUI's opaque background (rows scroll behind it).
- The variables' defaults sit on the least specific rule, and the
  background declarations (also on hover and selected, to beat MUI's opaque
  colours there) set no variables, so a more specific MUI selector can't
  reset a tint.
- Plain rows are shaded in the accent colour, tinted rows in black (white in
  dark mode) at lower opacities (`ACCENT_SHADES`, `NEUTRAL_SHADES`): the
  first try shaded every row in the accent, and blue over the pending
  orange came out grey. Each kind of row sets its four shades
  (`--shade-stripe`, `-hover`, `-selected`, `-selectedHover`, the `tinted`
  class) and the states pick one, so the two never fight over specificity.
- Two small changes on plain rows: hover is the same blue shade on every row
  (the 2nd, 4th, ... rows had MUI's faint grey), and a selected row shows as
  selected on striped rows too (the stripe used to hide it). Touch screens
  get no hover shade, so a tapped row keeps its stripe (it used to lose it).
