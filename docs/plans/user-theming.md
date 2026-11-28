# User theming: an accent colour and panel shade of your own

**Status: being built (28 Nov 2026) on `feature/user-theming`.** See
"Changes while building" at the end for where the build differs from this plan.

## Why

Everyone in the household sees the same blue app. A little choice (an accent
colour, how the side panels are shaded) makes it feel like yours, and helps
tell two people's devices or two installs apart. It should stay a small,
safe set of choices: nothing a person can pick should make text unreadable or
money colours ambiguous.

## What a user can change (first version)

In Settings > Display and updates, a new "Colours" part under Theme:

- **Accent colour:** six swatches (Blue, the default; Teal; Purple; Green;
  Orange; Pink), from Material UI's own colour sets, so each has tested light,
  main and dark shades. Optionally a "Custom…" swatch with the browser's own
  colour input (`<input type="color">`, no new dependency), refused when its
  contrast with white text is under 4.5:1 (`getContrastRatio`, from Material
  UI), with a note saying why.
  - The accent is the palette's `primary`: the top bar in light mode, buttons,
    links, the selected sidebar row, focused fields, switches.
- **Side panels:** "Neutral" (today's `#f5f6f8` and `#1e1e1e`) or "Tinted" (a
  faint wash of the accent: a very light shade of it in light mode, a very
  dark one in dark mode).
- **Dark top bar:** "Grey" (today's) or "Accent" (the accent colour in dark
  mode too, Material UI's `enableColorOnDark`).
- A small preview beside the choices (a top bar, a sidebar row, a button,
  in the current mode) and a "Reset colours" button.

The light/dark/system choice and row density stay where they are.

**Not customizable, on purpose:** the money colours (green for money in,
red for money out, from `getCurrencyColour`: they carry meaning), the charts'
data colours (Net Worth's blues, greens and reds, Account Reports' greens:
they're chosen to read as accounts, assets and liabilities), and error and
warning colours. Fonts, corner roundness and spacing are out of scope.

## Where the choice is kept

Two options (see Open questions):

- **Per user** (recommended): a `userTheme` JSON column on `user` (migration),
  read with the main layout loader's user and saved with `PATCH
  /api/user/theme` through a `themeFromBody` column map (the accent's name or
  a `#rrggbb`, the panel and top bar choices). Your colour follows you to
  every device, and each household member can pick their own. The last
  theme is also kept in `localStorage`, so the app starts in it before the
  loader answers (no blue flash).
- **Per device**, in `localStorage` only, like the theme mode and row density.
  No backend change, but the Fold and the desktop are set separately.

## How (Material UI's supported way)

- `Theme/MainTheme.js` exports `makeAppTheme(choices)`, which builds the
  theme from the choices with `createTheme`: `colorSchemes.light.palette` and
  `colorSchemes.dark.palette` get `primary` (from the accent) and
  `background.sidebar` (neutral, or the accent mixed over the page's colour:
  Material UI exports `alpha`, `lighten`, `darken` and `getContrastRatio` but
  no blend, so "Tinted" is the accent `lighten`ed to about 96% in light mode
  and `darken`ed to about 88% in dark, a fixed colour rather than a
  see-through one). `appTheme` stays the default
  (`makeAppTheme({})`), so the login screen and the loading spinner, which
  render before anyone is known, keep today's look.
- `MainLayout` makes the theme with `useMemo` from the saved choices and gives
  it to its `ThemeProvider`; a change in Settings updates it at once.
- Turn on Material UI's CSS variables (`cssVariables: true`). It's what
  Material UI recommends with `colorSchemes`: switching light and dark no
  longer re-renders the app, and colours are read as `theme.vars.palette.*`
  (the panel override already reads `(theme.vars || theme).palette`). The
  cost: with CSS variables `theme.palette.mode` doesn't follow the mode, so the
  three places that check it move to `theme.applyStyles("dark", …)`:
  `StripedDataGrid.jsx` (the striped rows' grey), `AutocompleteGroups.js`
  (the group headings) and `Topbar.jsx` (the dark top bar).
- The scrollbar colours in `MuiCssBaseline` stay as they are (they suit both
  modes and no choice touches them).

## Tests

- **Unit:** `makeAppTheme` for each accent and panel choice in both schemes
  (the colours it puts in the palette; a custom colour below 4.5:1 refused),
  and `themeFromBody` in the backend (if per user).
- **API:** `PATCH /api/user/theme` refuses a bad accent or a colour that isn't
  `#rrggbb` (if per user).
- **Page:** pick Teal and Tinted in Settings, see the top bar and the sidebar
  change at once and after a reload, reset, on the desktop and the cover
  screen. One dark-mode screenshot of the Dashboard with an accent, so dark
  mode is covered by a baseline for the first time.
- Every existing screenshot stays the same as long as the default is today's
  blue and neutral panels. Turning on CSS variables mustn't change them either;
  a full suite after phase 1 checks that.

## Phases and effort

1. **Groundwork** (half a day): `makeAppTheme`, CSS variables on, the three
   mode checks moved to `applyStyles`, unit tests, a full suite to see nothing
   moved.
2. **Settings** (half a day): the Colours part with swatches, the preview and
   Reset; saved per device; the page test and the dark screenshot.
3. **Per user** (half a day, only if chosen): migration, route, loader, the
   `localStorage` start-up copy, API test.

About a day and a half in all; minor version bump (2.30.0).

## Decisions (28 Nov 2026)

The user took every recommendation: saved **per user** (phase 3 is in),
**swatches plus a custom colour** checked for contrast, and **Tinted panels and
the accent top bar in dark mode** in the first version. No household default
for now (question 4, left at its recommendation).

## Open questions

1. **Per user or per device?** Recommended: per user (your colour on every
   device, each member their own).
2. **A custom colour, or swatches only?** Recommended: swatches plus a custom
   colour checked for contrast.
3. **Tinted panels and the accent top bar in dark mode: in or out of the first
   version?** Recommended: in (both are one palette value each).
4. **Should the household have a default** (an admin choice for everyone),
   with each person's choice on top? Recommended: not now; nobody needs it yet.

## Changes while building (28 Nov 2026)

- **No CSS variables.** About fifteen places read `theme.palette` in
  JavaScript, not three: the Net Worth and Portfolio chart overlays
  (`NetWorthBrush.jsx`, `PortfolioCharts.jsx`), the grids' stripes and money
  colours (`StripedDataGrid.jsx`), `CurrencyEditCell.jsx`, `AccountBalance.jsx`,
  the reports' reference lines, ... With `cssVariables: true`, `theme.palette`
  stays the light scheme's, so all of them would draw light colours in dark
  mode. CSS variables aren't needed for theming (a new theme object re-renders
  the app, as switching light and dark already does), so they stay off and the
  three `palette.mode` checks stay. The top bar's now reads a palette colour
  of our own, `topBar`, instead.
- **Three columns, not one JSON column:** `userThemeAccent`,
  `userThemePanels`, `userThemeTopBar` (migration 029, null for the default),
  so `themeFromBody` is an ordinary `pickColumns` map. MariaDB's JSON is text,
  which would have needed its own parsing and checks.
- **No separate preview.** The app changes as soon as a choice is made, so
  the app itself is the preview; only the dark top bar can't be seen from light
  mode, and its help text says so.
- **Swatch shades:** each accent is the shade of its colour set that reads at
  4.5:1 on white: blue, teal, purple and pink 700, green 800 (700 is 4.1),
  and Orange is deep orange 900 (no plain orange shade passes). The dark
  scheme takes each set's 200 shade, as Material UI's blue does; a custom
  colour is lightened half way to white there.
- **Tinted panels:** the accent lightened by 94% (light) and darkened by 82%
  (dark), so the dark one stays a little lighter than the page.
- The colour input applies a custom colour when its picker closes (the
  native `change` event; React's `onChange` fires on every move).
