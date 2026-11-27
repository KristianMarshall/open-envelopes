# Settings navigation: a list of sections

**Status: planned (27 Nov 2026), waiting for a go.** Option 1 of the four
mockups (a list of sections, a page per section), chosen 27 Nov 2026.

## Why

Settings has seven tabs in one scrolling row: Budget Config, Accounts,
Vendors, Users, Assistant, Connected apps (only with MCP on) and Display. On
the cover screen four fit and the row shows no arrow, so Assistant, Connected
apps and Display can't be seen at all; the inner screen cuts off at
"Connected"; the desktop shows one long row of unrelated things. Every new
section makes it worse.

## What it looks like

Sections in groups, each with a one-line description:

| Group     | Section             | Path                       | Description                            |
| --------- | ------------------- | -------------------------- | -------------------------------------- |
| Budget    | Budget Config       | `/settings/budget`         | Envelopes, groups and your pay         |
| Budget    | Accounts            | `/settings/accounts`       | Budget and investment accounts         |
| Budget    | Vendors             | `/settings/vendors`        | Who you pay                            |
| Household | Users and passkeys  | `/settings/users`          | Who shares the budget, invite links    |
| Household | Connected apps      | `/settings/connected-apps` | Claude and other apps using the budget |
| This app  | Assistant           | `/settings/assistant`      | Models, approvals and memory           |
| This app  | Display and updates | `/settings/display`        | Theme, row height, updates, backups    |

Only Budget Config's path changes (it was `/settings` itself); "Users" and
"Display" get the longer names, their paths stay.

- **Wide page** (the page's width, `usePageMediaQuery("up", "xl")`, 1536px:
  your desktop, whose page is about 1746px beside the app's sidebar; first
  planned at 900px, but in a 1440px window Budget Config's table, beside the
  list and its own panel (To Allocate, the pay), got about 620px and
  scrolled sideways): a
  250px list on the left of the Settings page, sticky below the top bar, the
  section's title and page beside it. The open section is highlighted.
  `/settings` opens Budget Config (`<Navigate to="budget" replace />`), as it
  does today.
- **Narrow page** (the Fold's inner and cover screens, and a desktop window
  made narrow): `/settings` is the list, full width, with the descriptions
  and a `›` on each row. A section opens full width under a bar with a back
  arrow ("Back to Settings", to `/settings`) and its title. Budget Config's
  table gets the whole width on the Fold.
- Moving between the two (turning the Fold, opening the assistant's drawer)
  needs nothing special: both read the same address.

## Built so a new section is one entry

`Pages/Settings/sections.jsx` is the one list, used by the routes, the
side list and the phone list:

```js
export const SETTINGS_GROUPS = [
  {
    title: "Budget",
    sections: [
      {
        path: "budget",
        title: "Budget Config",
        description: "Envelopes, groups and your pay",
        Icon: TuneIcon,
        lazy: () => lazySection("BudgetSettings", "loader"),
      },
      // ...
    ],
  },
  // ...
];
```

- `lazy` returns `{ Component, loader }` (the shape React Router's `lazy`
  wants; `lazySection` reads both from `Pages/Settings/index.js`). A section
  with no loader leaves it out.
- `show(mainData)` (optional) hides a section: Connected apps has
  `({ mcpEnabled }) => mcpEnabled`. Nothing else has one.
- `Routes/index.jsx` builds Settings' children from the list
  (`settingsRoutes()`, with the same `errorElement`), so adding a section
  touches no route code.
- `Layout/SettingsLayout.jsx` replaces the tabs: it renders `SettingsNav`
  (the list, `Pages/Settings/SettingsNav.jsx`, MUI `List`, `ListSubheader`
  and `ListItemButton` with `NavLink`) beside the `Outlet` on a wide page, or
  the list or the section with its back bar on a narrow one. The section's
  title comes from the list; the pages that have a title of their own (Users,
  Assistant, Connected apps, Display) drop it, so there's one heading per
  page.
- The assistant's page line (`eb-backend/Assistant/pageContext.js`,
  `SETTINGS_TABS`, renamed `SETTINGS_SECTIONS`) can't import the frontend's
  list (separate packages). A backend unit test reads
  `eb-frontend/src/Pages/Settings/sections.jsx` as text and checks every
  `path: "..."` has an entry (skipped when the file isn't there, like the
  user guide test), so a new section can't be forgotten there. `""` becomes
  "Settings" (the list) and `budget` is Budget Config.

To add a section: a page in `Pages/Settings/` (exported from its
`index.js`), an entry in `sections.jsx`, a line in `SETTINGS_SECTIONS`, a
mention in the user guide. `AGENTS.md` says so.

## Out of scope

No search in Settings, no changes inside the sections, no new icons
package (`@mui/icons-material` is already there), and no new routes for the
sidebar or the account menu: their `/settings` and `/settings/users` links
still work.

## Tests

- **Unit:** the backend test above. The routes made from the list (every
  section has a path, title, description, icon and `lazy`; paths unique) in
  `sections.test.js`.
- **Page tests** (`@settings`):
  - the seven `page.goto("/settings")` that mean Budget Config become
    `/settings/budget` (`interactions.spec.js`, `pages.spec.js`,
    `support/responsive.js`);
  - `responsive-layout.spec.js`'s "every page is reachable from the sidebar
    and the settings tabs" reaches the sections through the list (by link
    name) on every device;
  - new: on the cover screen `/settings` shows the list, a row opens its
    section, the back arrow returns; on the desktop `/settings` opens Budget
    Config with it highlighted in the side list; Connected apps is listed
    (the e2e backend has MCP on);
  - the assistant's page line for `/settings/budget` and `/settings` (the
    existing "the assistant knows the page" test and the backend unit test).
- **Snapshots:** every Settings ARIA snapshot and screenshot changes
  (`pages.spec.js` settings tests, `responsive-screens.spec.js`
  `settings-*` on all three screens, plus a new `settings-list` on cover and
  inner). Screenshots must be re-recorded on your machine (this container
  draws text slightly differently); I'll look at the new ones here first.

## Effort

About a day:

1. The list, routes and layout; Budget Config's path; titles moved out of
   the pages. Half a day.
2. The assistant's page line and its test; the user guide ("tabs" become
   "sections", the new names) and its copy in `eb-backend/Assistant/guides/`;
   `AGENTS.md`. An hour or two.
3. Tests above, a full suite run, and the ARIA snapshots; screenshots for
   you to re-record. A couple of hours.

Version: minor (2.29.0), a visible change on every screen.

## Decisions (defaults; say if you'd like them otherwise)

- The groups and names in the table above ("Users and passkeys", "Display
  and updates"; "This app" holds the Assistant).
- The side list on a page 1536px or wider (your desktop; the inner screen,
  a laptop-sized window and the desktop with the assistant's drawer open get
  the phone list).
- Budget Config moves to `/settings/budget`; `/settings` opens it on a wide
  page.
