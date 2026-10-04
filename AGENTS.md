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

- MUI X DataGrid v8 with custom columns from `Components/CustomColumns/`
- Custom edit cells in `Components/CustomEditCells/`
- Use `StripedDataGrid` wrapper for striped rows
- Auto-update via `useSSEvents` hook with `tableApiRef.current.updateRows()`

### MUI Text Fields and Slots

- For `TextField`, pass input-component props through `slotProps.input` and native input attributes through `slotProps.htmlInput`. Avoid the deprecated `InputProps`, `inputProps`, and `InputLabelProps` props.
- In the installed MUI 7 Autocomplete API, `renderInput` params still use `InputProps`, `InputLabelProps`, and `inputProps`. Destructure and map them to `TextField.slotProps.input`, `TextField.slotProps.inputLabel`, and `TextField.slotProps.htmlInput`, preserving refs, event handlers, and adornments.
- Customize a Date Picker's TextField through picker `slotProps.textField`; use nested TextField `slotProps` for input customization.
- References: [TextField migration](https://mui.com/material-ui/migration/migrating-from-deprecated-apis/), [Autocomplete custom input](https://mui.com/material-ui/react-autocomplete/#custom-input), [Date Picker custom field](https://mui.com/x/react-date-pickers/custom-field/).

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
