# Agent Development Guide

## Build & Development Commands

**Backend (eb-backend):**

- `yarn install` - Install dependencies
- `yarn start` - Run dev server with nodemon (watches .js, .sql, .json, .env)
- `yarn lint` - Run ESLint (exits on warnings)

**Frontend (eb-frontend):**

- `yarn install` - Install dependencies (Yarn 4.1.1)
- `yarn dev` - Run Vite dev server with HMR debugging
- `yarn build` - Production build with Vite
- `yarn lint` - Run ESLint (exits on warnings)

## Code Style Guidelines

### Import Style

**Backend (CommonJS):** `const { asyncHandler } = require("../Middleware");` - destructuring for local modules, require for third-party
**Frontend (ES Modules):** `import { GridActionsCellItem } from "@mui/x-data-grid";` - named imports, group external then local

### Naming Conventions

- **Variables/Functions**: `camelCase` - `getTransactions`, `tableData`
- **Components**: `PascalCase` - `Dashboard`, `MonthSelector`
- **Constants**: `UPPER_SNAKE_CASE` - `schemaVersion`, `tableName`
- **Files**: Backend: `PascalCase.route.js`, `lowercase.queries.js`; Frontend: `PascalCase.jsx`, `camelCase.js`

### Formatting

- ESLint enforces style with `--max-warnings 0` (no warnings allowed)
- Backend: `eslint:recommended`, `no-unused-vars` (prefix unused args with `_`)
- Frontend: `eslint:recommended` + React plugins, `react/prop-types` disabled
- Console: only `console.warn` and `console.error` allowed
- Arrow functions preferred for callbacks

### Type Handling

- No TypeScript; use JSDoc for backend documentation
- React types inferred from props
- Date/Time: use Luxon (Backend: `luxon`, Frontend: `@mui/x-date-pickers` with `AdapterLuxon`)
- Database: MySQL with `decimalNumbers: true` for precise decimals

### Error Handling

**Backend:** Always wrap async routes with `asyncHandler`; throw `ApiError(status, message)` for validation errors

```javascript
router.get(
  "/",
  asyncHandler(async (req, res) => {
    /* ... */
  }),
);
if (isNaN(id)) throw new ApiError(400, "Invalid ID");
```

**Frontend:** Use `fetchWrapper` for all API calls; catches and throws `ApiError` automatically

```javascript
const response = await fetchWrapper({
  method: "POST",
  url: "transaction",
  body: { id },
});
```

### React Patterns

- Functional components with hooks only (no class components)
- `useState` for local state, `useLoaderData` for route data
- `useEffect` for side effects (include dependency array)
- `useRef` for DataGrid API refs and non-rendering values
- Minimal `StateContext` for global UI state only
- Cleanup in useEffect return (e.g., SSE listeners)

### Backend Routes & Queries

**Routes:** `router.route("/resource").get(asyncHandler(...))` pattern; always validate inputs before queries
**Queries:** Functions in `db/queries/` use `querySql()`, `tableInsert()`, `tableUpdate()`, `tableDelete()` from `db/db.js`; validate and throw `ApiError`

### SSE (Server-Sent Events)

- Backend: Emit events with `sendEvent(tableName, data, triggeringSessionID)` after mutations
- Frontend: Use `useSSEvents(tableApiRef, tableName)` hook for DataGrid auto-updates
- Events skip triggering session to avoid echo; triggers router revalidation

### DataGrid

- Current UI dependencies are Material UI 7.3.11 and MUI X 8.29.3 (confirm `package.json` and `yarn.lock` before applying version-specific guidance).
- Use MUI X Data Grid v8 with custom columns from `Components/CustomColumns/`
- Custom edit cells in `Components/CustomEditCells/`
- Use `StripedDataGrid` wrapper for striped rows
- Auto-update via `useSSEvents` hook with `tableApiRef.current.updateRows()`
- Pass `showToolbar` whenever a grid should display its toolbar, including when providing a custom `slots.toolbar`.
- Compose custom toolbars with X `Toolbar` and `ToolbarButton`; use `ToolbarButton` for toolbar actions so keyboard roving focus works. When rendering a Material `Button`, spread the render props and call its supplied `onClick` before the action handler.
- Use the v8 `QuickFilter`, `QuickFilterTrigger`, `QuickFilterControl`, and `QuickFilterClear` components instead of deprecated `GridToolbarQuickFilter`. Keep filters collapsed by default when matching the compact search-icon control. Give the trigger, input, and clear button accessible names.
- When customizing `QuickFilterControl`, render Material `TextField` through its `render` prop and map the control ref to `inputRef`; putting the ref on the TextField root does not focus the input. Forward Quick Filter `slotProps` and put the input's accessible name in `slotProps.htmlInput`.
- Use `ExportCsv` for CSV export. MUI X v8 removed the density selector from the default toolbar; for a custom density control, use the grid's `density` value with a controlled selection component.
- `getActions` is deprecated in MUI X 8.19+. Define action columns with `renderCell` and wrap `GridActionsCellItem` children in `GridActionsCell`.
- Keep non-primitive Data Grid props stable. In particular, define static `columns` outside the component or memoize dynamic definitions with stable dependencies; recreating columns can cause unnecessary renders and reset column widths or order. Keep `slots` and `initialState` stable where practical.
- Material UI v7's `@mui/material/Grid` is the current Grid API: use `size={{ xs: 12, lg: 3 }}` rather than legacy `item xs={12} lg={3}`. Put layout styling such as `gap`, `alignItems`, and `maxWidth` in `sx`. Import `GridLegacy` only when maintaining an intentional legacy layout.
- References: [Toolbar](https://v8.mui.com/x/react-data-grid/components/toolbar/), [Quick Filter](https://v8.mui.com/x/react-data-grid/components/quick-filter/), [Data Grid performance](https://v8.mui.com/x/react-data-grid/performance/), [Grid migration](https://v7.mui.com/material-ui/migration/upgrade-to-grid-v2/).

### MUI X Charts

- In MUI X Charts v8, `ChartContainer` is deprecated; use `ChartsContainer` when all children are SVG chart elements.
- `ChartsLegend` is an HTML component. When a chart includes a legend, compose `ChartsDataProvider`, `ChartsWrapper`, `ChartsLegend`, and `ChartsSurface`, keeping the legend inside the provider but outside the SVG surface. Use `ChartsWrapper`'s `legendPosition`, `legendDirection`, and `hideLegend` for layout.
- `ChartsLegend.direction` accepts `"horizontal"` or `"vertical"`; it is not a CSS `flex-direction` value. Long horizontal legends can consume the chart's drawing width, so check the SVG's rendered dimensions.
- A responsive chart needs a parent with intrinsic dimensions; otherwise provide `width` and `height`. Treat MUI's missing chart width/height console errors as layout defects, not harmless warnings.
- Reference: [Charts composition](https://v8.mui.com/x/react-charts/composition/).

### MUI 7 Text Fields and Slots

- For `TextField`, pass input-component props through `slotProps.input` and native input attributes through `slotProps.htmlInput`. Avoid the deprecated `InputProps`, `inputProps`, and `InputLabelProps` props.
- In the installed MUI 7 Autocomplete API, `renderInput` params still use `InputProps`, `InputLabelProps`, and `inputProps`. Destructure and map them to `TextField.slotProps.input`, `TextField.slotProps.inputLabel`, and `TextField.slotProps.htmlInput`, preserving refs, event handlers, and adornments.
- Customize a Date Picker's TextField through picker `slotProps.textField`; use nested TextField `slotProps` for input customization.
- For `ListItemText`, use `slotProps.primary` and `slotProps.secondary` instead of `primaryTypographyProps` and `secondaryTypographyProps`.
- `Tooltip` accepts `title`, not typography props. For aligned or otherwise styled tooltip copy, pass a `Typography` element as `title` rather than forwarding typography props to the trigger.
- Icon-only controls need an accessible name via `aria-label` (for example, month navigation and quick-filter trigger/clear buttons).
- With React 18 and Material UI v7, keep `react-is` aligned with the React version. This workspace pins `react-is` to `18.3.1` using Yarn `resolutions` to avoid React element validation mismatches.
- References: [MUI v7 upgrade guide](https://v7.mui.com/material-ui/migration/upgrade-to-v7/), [TextField migration](https://v7.mui.com/material-ui/migration/migrating-from-deprecated-apis/), [Autocomplete custom input](https://v7.mui.com/material-ui/react-autocomplete/#custom-input), [Date Picker custom field](https://v8.mui.com/x/react-date-pickers/custom-field/).

### Database

- MySQL via `mysql2` with pooling
- Migrations: Numbered SQL files in `db/migrations/` - increment `schemaVersion` in `db.js`
- Auto-creates schema, views, procedures on first connect
- Use `transactionWrapper()` for multi-query operations

### Authentication

- WebAuthn via `passport-fido2-webauthn` for passwordless auth
- MySQL-backed sessions with 1-week cookie max-age
- All `/api/*` routes gated by `req.isAuthenticated()` middleware
- Public routes: `/login` and `/register` in `Auth.route.js`

### Environment Variables

**Backend (.env):** `PORT`, `CORS_ORIGIN` (comma list), `SESSION_SECRET`, `MYSQL_*` keys, `NODE_ENV=development` for morgan logging
**Frontend (.env):** `VITE_APP_BACKEND_URL`, `VITE_APP_BACKEND_PORT`, `VITE_APP_BACKEND_KEY`

### File Organization

```
eb-backend/
  Routes/           - Express route definitions
  db/queries/       - Database query modules (mirror Routes/)
  Middleware/       - Express middleware
  Services/         - Business logic (auth, passport)
  utils/            - Utilities (ApiError, common.js)

eb-frontend/
  src/
    Components/     - Reusable UI components
    Pages/          - Route page components
    Routes/         - Route definitions and loaders
    Context/        - React context providers
    Hooks/          - Custom React hooks
    Layout/         - Layout components
    utils/          - Utilities (api.js, common.js)
```

### When Adding Features

1. **Backend**: Create route in `Routes/`, matching queries in `db/queries/`, emit SSE events
2. **Frontend**: Create page in `Pages/`, add route in `Routes/`, use `fetchWrapper` for API calls
3. **Components**: Follow MUI patterns, use existing custom columns/edit cells as templates
4. **Testing**: Add Playwright tests in `tests/` directory when implementing features

### Code Quality

- Run `yarn lint` before committing (both frontend and backend)
- No linting warnings allowed
- Use `asyncHandler` wrapper for all async route handlers
- Validate user inputs before database operations
- Centralized error handler in `Middleware/errorHandler.js`
- Frontend errors surfaced via route `errorElement` and snackbar
