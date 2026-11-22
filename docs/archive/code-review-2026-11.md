# High-level code review (2026-11-12)

**Status: archived.** The top five findings were fixed 2026-11-12. Of the "Smaller things" at the end, the SSE heartbeat, the legacy login path, the dead code and `multipleStatements` (only the setup and migration scripts' own pool has it; Got Paid's query is one statement) were done by 2026-11-21; the license import was left as it is, since it works.

A quick read of the backend core (`index.js`, `db/db.js`, middleware, routes,
queries, auth services) and the frontend core (`utils/api.js`, `MainLayout`,
route loaders, the Transactions and Envelope Transfer pages, the SSE and
history hooks). Not a line-by-line audit: nothing was run, and the Dashboard,
Net Worth, Account Reports and Budget Config pages were only skimmed.

Items already in `KNOWN_ISSUES.md` are not repeated as findings; where a
finding would also close one, it says so.

| #   | Finding                                                           | Kind                         | Effort |
| --- | ----------------------------------------------------------------- | ---------------------------- | ------ |
| 1   | `querySql` swallows connection errors and reconnects by hand       | Bug waiting to happen        | Low    |
| 2   | Session cookie and body parsers leave cross-site requests open     | Security                     | Low    |
| 3   | Request bodies go straight into `INSERT`/`UPDATE`                  | Error handling, security     | Medium |
| 4   | Every save and every SSE event reloads the whole page's data       | Missed framework feature     | Medium |
| 5   | Each grid page re-writes the same save/restore/delete functions    | Maintainability, duplication | Medium |

## 1. `querySql` swallows connection errors and reconnects by hand

**Where:** `eb-backend/db/db.js`, `querySql` (the `catch` block) and
`connectDatabase`.

**Why it matters:** when a query fails with `ECONNREFUSED` or "Pool is
closed.", `querySql` logs, starts `closeDatabase()` and `connectDatabase()`
without awaiting either, and then **returns `undefined` instead of throwing**.

- The caller carries on with `undefined`. Routes then fail with a `TypeError`
  somewhere else (`result.insertId`, `category[0]`), or answer 200 with an
  empty body. Inside a `transactionWrapper` the callback doesn't see a failure,
  so the wrapper goes on to `commit()`.
- Neither promise is awaited or caught. `connectDatabase()` loops for ever
  with a 5 second sleep, and every failing request during an outage starts
  another loop, each creating its own pool and overwriting the module's
  `pool`. A rejection from it is an unhandled rejection, which ends the
  process on current Node.
- `connectDatabase()` also re-reads the schema version and can run migrations,
  now from several loops at once.

None of it is needed: a `mysql2` pool opens new connections on demand, so it
recovers by itself once the database is back.

**Simpler alternative:** delete the `catch` branch and let the error
propagate. `asyncHandler` and `errorHandler` already turn it into a 500 (map
connection errors to 503 if the distinction is wanted). Keep
`connectDatabase()`'s retry loop for start-up only.

**Effort:** low. About ten lines removed.

**Status:** fixed 2026-11-12. `querySql` now logs and rethrows every error.
`connectDatabase()` is only called at start-up, so its "already connected"
check and the `shutdownHandlersRegistered` flag are now unreachable and can be
removed in a later clean-up.

## 2. Session cookie and body parsers leave cross-site requests open

**Where:** `eb-backend/index.js` (session setup, `multer().none()`,
`express.urlencoded`), `eb-backend/Routes/Auth.route.js` (`GET /api/logout`),
`eb-backend/Middleware/apiKeyRestriction.js`.

**Why it matters:** the only thing protecting the API from another site is
the session cookie, and it is configured with `maxAge` alone: no `sameSite`,
no `secure`.

- Without `sameSite`, the protection depends on the browser's default.
  Chromium treats the cookie as Lax (with an exception for top-level POSTs in
  the first two minutes after the cookie is set); Firefox and Safari do not
  apply the same default.
- The app parses `multipart/form-data` and `application/x-www-form-urlencoded`
  on every route. Those are the content types a plain HTML form on another
  site can send without a CORS preflight, and the routes read `req.body`
  whatever parser filled it. The frontend only sends JSON (`fetchWrapper`;
  there is no `FormData` in `src`), so those two parsers only serve an
  attacker.
- Logout is a `GET`, so any page can sign the user out with an `<img>` tag.
- `apiKeyRestriction.js` (keys `"foo"`, `"bar"`, `"baz"`) is not mounted, yet
  `fetchWrapper` still sends `x-api-key` from `VITE_APP_BACKEND_KEY`, a value
  that ends up in the public bundle. It looks like protection and isn't.

For a budget app reachable from the internet, this is cheap to close.

**Simpler alternative:**

```js
cookie: {
  maxAge: 1000 * 60 * 60 * 24 * 7,
  sameSite: "lax", // or "strict"
  secure: process.env.NODE_ENV === "production",
},
```

Remove `multer` and `express.urlencoded` (and the `multer` dependency), make
logout a `POST`, and delete `apiKeyRestriction.js`, the `x-api-key` header and
`VITE_APP_BACKEND_KEY`. Check the legacy `passport-fido2-webauthn` login still
works with JSON only before removing the parsers (it uses `fetch`, so it
should).

**Effort:** low.

**Status:** fixed 2026-11-12. The cookie is `sameSite: "lax"` with
`secure: "auto"` (set when the request arrived over HTTPS, so it doesn't
depend on `NODE_ENV` and plain `http://localhost` keeps working). `multer`,
`express.urlencoded` and the unused `cookie-parser` are gone, logout is a
`POST`, and `apiKeyRestriction.js`, the `x-api-key` header and
`VITE_APP_BACKEND_KEY` (Dockerfile and compose files too) are removed.

## 3. Request bodies go straight into `INSERT`/`UPDATE`

**Where:** `eb-backend/db/db.js` (`tableInsert`, `tableUpdate`), called with
`req.body` from `Routes/Transactions.route.js`, `CategoryTransfer.route.js`,
`Categories.route.js` (envelopes and groups) via their `db/queries/*` modules.
`Middleware/errorHandler.js`.

**Why it matters:** SQL injection is covered (`escapeId` for column names,
placeholders for values), but nothing else is.

- The body's keys become the column list. Any key that isn't a column is a
  database error, so every page has to strip its grid-only fields by hand
  (`newRow: undefined, gridRowID: undefined, id: undefined, ...`, repeated in
  each save function). One forgotten field is a 500.
- `errorHandler` sends `err.message` for every error, so those 500s return the
  raw driver message (table and column names, the failing SQL fragment) to the
  browser.
- A `PATCH` with only an ID builds `UPDATE t SET  WHERE ...`, a syntax error.
- `tableUpdate` never checks `affectedRows`, which is the "saving a row
  deleted elsewhere reports success" entry in `KNOWN_ISSUES.md`.
- Any column can be written, including ones the server manages
  (`categoryDeleted`, an envelope's ID on insert). Types are whatever MariaDB's
  strict mode accepts.
- Meanwhile `Account.queries.js` does it properly, with about 100 lines of
  hand-written validation for one table. The two styles will keep diverging.

**Simpler alternative:** one small helper and a column map per table, used by
every route:

```js
// utils/pick.js
const pickColumns = (body, columns) => { /* keep known keys, run each
  column's check (parseId, parseISODate, toBoolean, finite number, string
  length), throw ApiError(400) on a bad value, ignore unknown keys */ };

// Transaction.queries.js
const columns = {
  transactionDate: parseISODate, transactionAmt: finiteNumber,
  categoryID: parseId, accountID: parseId, vendorID: nullable(parseId),
  transactionPending: toBoolean, transactionMemo: text(255),
};
```

Unknown keys are dropped, so the frontend can send the row as it is. In
`tableUpdate`, throw `ApiError(400, "Nothing to update")` for an empty set and
`ApiError(404)` when `affectedRows` is 0. In `errorHandler`, send the message
only for `ApiError` and a fixed "Internal server error" otherwise. (A schema
library such as `zod` does the same job; the helper avoids a dependency.)

**Effort:** medium. Four tables, plus re-running the interaction tests, since
undo and bulk edit depend on the exact row shapes.

**Status:** fixed 2026-11-12, for vendors as well (their body was passed
through too). `utils/pickColumns.js` holds the helper and the checks; each
query module has its column map and a `<thing>FromBody(body, isNew)` that the
route calls. `tableUpdate` answers 400 for an empty update and for a missing
row ("This row no longer exists."), and `errorHandler` no longer sends driver
messages (duplicate-key and foreign-key errors become a 400 with a plain
message). Not done: the pages still strip their grid-only fields, which is
now harmless and goes away with finding 5. The `KNOWN_ISSUES.md` entry
"Saving a row that another session deleted shows it again" lives on
`feature/fill-handle-list-view`; its backend half is fixed by this, and what
remains is closing the phone edit dialog when an SSE delete removes its row.

## 4. Every save and every SSE event reloads the whole page's data

**Where:** `eb-frontend/src/Layout/MainLayout.jsx` (`eventSource.onmessage`),
the page loaders (`Pages/Transactions/index.js`, `Pages/CatTransfer/index.js`),
`Routes/index.jsx`, and 23 `revalidator.revalidate()` calls in the pages
(two carry the comment "TODO this is very BAD").

**Why it matters:** the pages call `revalidate()` after a save only to refresh
the sidebar balances, and `MainLayout` calls it for every SSE event.
Revalidation re-runs every active loader, and the Transactions loader fetches
the entire, unpaged transaction table plus four lookup lists. The grid then
ignores those rows on purpose (`useState(transactions)`, as the undo section
of AGENTS.md explains). So the largest request in the app is repeated after
every edit and its result thrown away.

It multiplies with bulk edit: a fill over 30 rows is 30 PATCHes, 30 SSE
events, and so 30 full reloads in every other open tab. It grows with the
table, and it is the source of the stale-loader race the grids now work
around.

**Simpler alternative:** React Router already has the switch for this.

1. Debounce the SSE revalidation in `MainLayout` (one trailing call per
   ~250 ms). A few lines, and it removes the 30× case.
2. Split each grid page's loader in two: the rows, on a route with
   `shouldRevalidate: () => false` (the grid owns them after the first load),
   and the lookups and balances, which keep revalidating. The sidebar route
   (`id: "sidebar"`) already is the second half for balances.

With that, `revalidate()` after a save costs two small requests instead of
the whole table, and the "very BAD" TODOs can go.

**Effort:** low for step 1, medium for step 2 (three grid pages and their
tests).

**Status:** fixed 2026-11-12 for Transactions and Envelope Transfer. SSE
events now cause one revalidation per burst (200 ms after the last event).
Each of the two pages exports a `rowsLoader`, mounted on a parent route with
`shouldRevalidate: () => false`; the page is the index child and keeps the
lookups in its own loader, so `useLoaderData()` in the page and its edit
cells is unchanged apart from the rows. Left as they are: Net Worth (it
re-applies loader rows on purpose), Settings > Accounts and Vendors (small
tables), and the Dashboard and Budget Config, which render loader data
directly.

## 5. Each grid page re-writes the same save/restore/delete functions

**Where:** `eb-frontend/src/Pages/Transactions/Transactions.jsx` (lines
52-146), `Pages/CatTransfer/CatTransfer.jsx` (lines 100-190),
`Pages/NetWorth/NetWorth.jsx`, `Pages/Settings/AccountSettings.jsx`,
`Pages/Settings/VendorSettings.jsx`.

**Why it matters:** the shared hooks (`useGridRowHistory`, `useGridBulkEdit`,
`deleteGridRows`, `useSSEvents`) are well factored, but each page feeds them a
hand-written set of the same eight functions: `getRowId`, `isNewRow`, save
(POST or PATCH), restore (POST with the old ID), delete one, delete many, add
an empty row, delete a row. They differ only in the URL, the ID field and
which fields are dates. Inside `Transactions.jsx` alone the date conversion
and the field stripping are written out three times, with small differences
between the copies (`vendorID: undefined` on POST, `null` on PATCH;
`skipRowEqualCheck` stripped in one of three). Those differences are where
the bugs come from, and the next two grids (Budget Config, Dashboard) will
each add another copy.

**Simpler alternative:** one factory in `utils/`:

```js
const api = createRowApi({
  url: "transaction",
  idField: "transactionID",
  dateFields: ["transactionDate"],
  nullable: ["vendorID"],
});
// api.getRowId, api.isNewRow, api.save, api.restore, api.remove, api.removeMany
```

and pass it to the hooks (`useGridRowHistory(apiRef, { ...api, onChange,
onError })`). If finding 3 lands first, the body no longer needs stripping at
all, and the factory is about 40 lines. Each page drops roughly 80.

**Effort:** medium. Mechanical, but it touches every grid page.

## Smaller things, not in the top 5

- **Dead code:** `eb-backend/db/oldQueries.js` (157 lines under
  `/* eslint-disable */`, referenced nowhere), `rotateArray` in
  `eb-backend/utils/common.js`, the commented-out requires in
  `Routes/Events.route.js`.
- **Wrong license package:** `src/MuiX/license.js` imports `LicenseInfo` from
  `@mui/x-license-pro@6.10.2`, while the v9 packages read `@mui/x-license`
  9.17.0. It works only because both store the key on the same
  `globalThis.__MUI_LICENSE_INFO__`. Import from `@mui/x-license` and drop the
  old dependency.
- **Legacy login path:** `passport-fido2-webauthn`, `Services/auth.service.js`,
  `Pages/Login/assertion-login.js`, `Pages/Login/base64url.js` and the
  `base64url` dependency in both packages exist only for credentials that
  predate migration 004. If the one user's passkey has a `webAuthnPublicKey`,
  about 400 lines and two dependencies can go. Note that
  `authenticationOptions` answers `legacy: true` for an unknown email and real
  options for a known one, which tells a caller whether an email is
  registered.
- **SSE stream has no heartbeat.** `Routes/Events.route.js` writes only when
  data changes; a reverse proxy with an idle timeout will drop quiet streams.
  A `: ping` comment every 30 seconds avoids it.
- **`multipleStatements: true` on the shared pool.** Only the setup and
  migration scripts and `AutoCatTrans.sql` need it. Everything is
  parameterised today, but it turns any future injection into arbitrary SQL;
  a second pool (or connection) for those scripts keeps it off the request
  path.
