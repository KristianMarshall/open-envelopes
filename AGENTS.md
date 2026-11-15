# Agent Development Guide

## Build & Development Commands

Use Node 24 (the Docker images' version). React Router 8, Vite 8 and ESLint 10 need at least Node 22.22 / 20.19.

**Backend (eb-backend):**

- `yarn install` - Install dependencies (Yarn 4.1.0)
- `yarn start` - Run dev server with nodemon (watches .js, .sql, .json, .env)
- `yarn lint` - Run ESLint (exits on warnings)
- `yarn test` - Unit tests (`node --test`, files in `test/*.test.js`; well under a second)

**Frontend (eb-frontend):**

- `yarn install` - Install dependencies (Yarn 4.1.1)
- `yarn dev` - Run Vite dev server with HMR debugging
- `yarn build` - Production build with Vite
- `yarn lint` - Run ESLint (exits on warnings)
- `yarn test` - Unit tests (Vitest, `src/**/*.test.js` beside the module; under a second). `yarn test:watch` re-runs them on save

**End-to-end tests (tests):** Playwright; needs Docker

- `yarn install` then `yarn playwright install chromium` - One-time setup
- `yarn test` - Start a throwaway MariaDB, the backend and the Vite dev server, then run every test (the full suite, before a push)
- `yarn test:api` - Only the API's rules over HTTP (`specs/api.spec.js`, `TEST_API=1`): the database, the backend and sign-in, but no page per test; about half a minute, nearly all of it start-up
- `yarn test:quick` - Everything except the layout checks of the four non-baseline devices (`TEST_QUICK=1`: layout runs on cover, inner and desktop only); for day-to-day work
- `TEST_TAGS=@transactions yarn test` - Only the tests tagged for one page (see "End-to-End Tests"); `TEST_WORKERS=2` limits the parallel workers
- `yarn test:preview` - Same tests against the production build (`vite build` + `vite preview`); run it after build-tooling or bundling changes
- `yarn test:update` - Re-record screenshots and ARIA snapshots after an intentional UI change
- `yarn report` - Open the HTML report (traces and screenshots for failures)

## Maintainability first

Maintainable code is the top priority, ahead of cleverness, generality and
small speed-ups. Prefer the plainest code that does the job:

- Build what the task needs, not what a future task might. No options,
  parameters, layers or abstractions without a second user today.
- Reuse the existing helpers and patterns (listed below) before adding new
  ones; a new pattern needs a reason another developer would agree with.
- Keep modules small and single-purpose, with a short comment at the top
  saying what the module is for and how a page uses it.
- Prefer a little repetition to an indirection that has to be traced to
  understand a page.
- Lean on the library most people use for a job (a protocol, auth, a UI
  component, an API client) instead of writing our own. A custom solution
  needs proof first: say what the common library can't do here, and show it.
- No new dependency without asking.
- When a plan doesn't fit the code, stop and say so instead of working
  around it.

## Code Style Guidelines

### Import Style

**Backend (CommonJS):** `const { asyncHandler } = require("../Middleware");` - destructuring for local modules, require for third-party
**Frontend (ES Modules):** `import { GridActionsCellItem } from "#mui-x/dataGrid";` - named imports, group external then local. Import Data Grid, Date Picker and Charts pieces through `#mui-x/dataGrid`, `#mui-x/datePickers` and `#mui-x/charts` (see "MUI X plan" under DataGrid), never from `@mui/x-*` directly

### Naming Conventions

- **Variables/Functions**: `camelCase` - `getTransactions`, `tableData`
- **Components**: `PascalCase` - `Dashboard`, `MonthSelector`
- **Constants**: `UPPER_SNAKE_CASE` - `schemaVersion`, `tableName`
- **Files**: Backend: `PascalCase.route.js`, `lowercase.queries.js`; Frontend: `PascalCase.jsx`, `camelCase.js`

### Formatting

- ESLint enforces style with `--max-warnings 0` (no warnings allowed)
- ESLint 10 flat config in each package's `eslint.config.js`
- Backend: `@eslint/js` recommended, `no-unused-vars` (prefix unused args and caught errors with `_`)
- Frontend: `@eslint/js` recommended + `@eslint-react/eslint-plugin` + `eslint-plugin-react-hooks` 7 (official hooks rules; `@eslint-react`'s duplicates are turned off) + `eslint-plugin-react-refresh`. `@eslint-react` needs `typescript` installed, pinned to 6.x because TypeScript 7 changed the JS API it uses
- Unused `eslint-disable` comments are errors; give each one a `-- reason`
- Console (frontend only): only `console.warn` and `console.error` allowed; the backend has no `no-console` rule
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
- Routing is React Router 8 data mode: import hooks and components from `react-router` (`react-router-dom` no longer exists) and `RouterProvider` from `react-router/dom`; top-level routes set `HydrateFallback` for the initial load
- `useEffect` for side effects (include dependency array)
- `useRef` for DataGrid API refs and non-rendering values
- Minimal `StateContext` for global UI state only; read it with React 19's `use(StateContext)` and render `<StateContext value={...}>` as the provider
- Cleanup in useEffect return (e.g., SSE listeners)

### Backend Routes & Queries

**Routes:** `router.route("/resource").get(asyncHandler(...))` pattern; always validate inputs before queries
**Queries:** Functions in `db/queries/` use `querySql()`, `tableInsert()`, `tableUpdate()`, `tableDelete()` from `db/db.js`; validate and throw `ApiError`
**Request bodies:** never hand `req.body` to `tableInsert()`/`tableUpdate()`. Each query module has a column map and a `<thing>FromBody(body, isNew)` (e.g. `transactionFromBody` in `Transaction.queries.js`) built on `pickColumns(body, columns, { required })` from `utils/pickColumns.js`, and the route passes its result on. It keeps the listed columns, checks each value (`id`, `date`, `amount(digits)`, `flag`, `text(max)`, `integer(min, max)`, `nullable(check)`), drops every other key (so pages may send grid-only fields) and answers 400 for a bad or missing value. Add a new column to its map or clients can't set it. `tableUpdate()` answers 400 for an update with nothing to set or for an ID that doesn't exist. `errorHandler` only sends the message of an `ApiError` or a 4xx; other errors answer "Internal server error", and duplicate-key and foreign-key errors become a 400 with a plain message

### Got Paid, monthly budgets and Extra transfers

Plan and reasoning: `docs/got-paid-rework.md`. Logic in `eb-backend/db/AutoCatTrans.sql`, run by `autoCatTransfer` (the preview and the tooltip total, `GET /envelope-transfer/autoTransfer?date=`) and `autoCatTransferInsert` (`POST` with `{ date }`; one `tableInsert` per row inside one transaction).

- Both calls need the user's local date as `yyyy-MM-dd` (the browser's `DateTime.now().toISODate()`; the backend validates it with `parseISODate` and answers 400 otherwise). It is the transfers' date and decides "this month", because the database server's clock is UTC.
- Each envelope gets its monthly budget minus what was moved in this month (transfers into it minus out of it, `catTranExtra` ones excluded), divided by the paycheques left (`FLOOR(timeOpLength / 12)` of Available to Budget minus the month's latest `catTranAutoTran`). With none left it gets the whole shortfall. It never gets more than the shortfall, nothing when full or over budget, and hidden or deleted envelopes are skipped. Moving money between envelopes counts as budgeting.
- An envelope's budget is for the period of its Frequency (`timeOpID`; none means monthly): monthly amount = `categoryBudget * timeOpLength / 12`, rounded to cents (`monthlyBudget()` in `utils/common.js` does the same in the browser). Budget Config shows it in the read-only Monthly column, and its "To Allocate" sum uses it.
- `categoryTransfer.catTranExtra` marks a transfer that doesn't count towards the monthly budget (it replaced the memo "Extra"; migration 007 flagged every memo starting with "Extra"). It is an ordinary editable checkbox column on Envelope Transfer, so it is undoable, exported and sent in SSE events.
- The Got Paid button is disabled while a click runs and asks first ("Transfer anyway?") when Available to Budget's balance (the sidebar loader's `categoryBalances`, route id `sidebar`) is below the total. `ToolbarActionButton` takes `disabled`.

### Budget assistant

Plan: `docs/ai-assistant.md` (spike findings: `docs/ai-assistant-spike.md`). Phase 1 was a read-only chat; phase 2 adds write tools that wait for the user's Approve. All tools are in `eb-backend/Assistant/tools/`.

- **Backend:** `Routes/Assistant.route.js` (`GET /api/assistant` -> `{ enabled, models: [{ id, label, provider, prices }], approval, mcp }`; `POST /api/assistant/chat` with `{ messages, today, modelID }`: validates `today` with `parseISODate`, at most 60 messages, JSON body limit, then `streamText` with `stopWhen: isStepCount(8)`, aborted when the client disconnects, piped back as the AI SDK UI message stream; its own per-IP limit, `ASSISTANT_RATE_LIMIT` per 15 minutes, default 100). `Assistant/aiSdkTools.js` turns the tool registry into AI SDK tools (an `ApiError` becomes the tool's error result, other errors are logged and hidden), `Assistant/model.js` picks the model, `Assistant/systemPrompt.js` is the prompt, `Assistant/mockModel.js` is the scripted test model.
- **Add a tool:** add `{ name, description, input (zod), readOnly, run(args, ctx) }` to a file in `Assistant/tools/` (listed in its `index.js`), plus a label in `eb-frontend/src/Assistant/toolLabels.js` ("Looked up vendors"). Nothing else changes.
- **Write tools (phase 2):** `readOnly: false`, plus `destructive: true` on deletes (names `delete_*`; a unit test checks it). One tool per real action of the app (transactions, envelope transfers and Got Paid, envelopes and their groups, accounts, vendors, net worth entries and items); a split has no query, so it isn't a tool. A tool's `run` calls the same `<thing>FromBody` and query function as the route, so it can't do what the API refuses (inline route logic such as the "not found" check on deletes is `assertDeleted` in `tools/schemas.js`). Tools take IDs; the read tools supply them (`list_envelope_groups`, `list_frequencies`, `list_net_worth_*` exist for that). Every write tool's input has a required `summary` (the sentence the approval card shows; `aiSdkTools.js` strips it before `run`, so anything else calling `run` strips it too).
- **Approval:** `Assistant/approval.js`. `streamText` gets `toolApproval: { name: "user-approval" }` for every non-readOnly tool and `experimental_toolApprovalSecret`, an HMAC of `SESSION_SECRET` with a fixed label (no extra env value); the model's call then ends the stream, and the frontend's `useChat` posts the continuation after Approve or Deny (`sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses`; the panel's adapter forwards MUI's buttons to `chat.addToolApprovalResponse`). The signature stops a client approving a call the server never asked about. The setting is `user.userAssistantApproval` (`"ask"`, the default, or `"allow"`, which sends an empty `toolApproval`): `GET /api/assistant` returns it as `approval`, `PATCH /api/assistant/settings` with `{ approval }` saves it, and the panel header's settings menu ("Ask before changes") sets it. The card's title is the tool's label plus the `summary` (`toMuiMessages.js`), and the raw arguments are collapsed through `slotProps.messageContent.partProps`.
- **SSE source ID:** the chat's tool writes pass `assistant:<tab ID>` as `ctx.sourceID` (`sseSourceID(req)` in the route: the `x-tab-id` header, validated with `validTabId`; plain `"assistant"` without one, and for MCP) instead of the tab's own ID, so the open page of the tab that chatted gets the events and its grids update like another session's would (`sendEvent` skips only an exact match). `sendEvent` adds `source` to the payload of such events; `MainLayout` skips `dropStale` for `source === "assistant:<this tab's ID>"`, so the asking tab keeps the undo step its assistant just made, while other tabs drop stale steps as usual.
- **Undo (phase 6):** a write tool's `run` can be wrapped with `recorded(table, kind, idsOf, run)` (`tools/recorded.js`): it reads the rows before and after and adds `change: { table, kind: "create"|"update"|"delete", rows: [{ id, before, after }], transferID? }` to the result, the rows as the database holds them (`table` is the undo resource's name; `delete_envelope` with a moved balance has the transfer's ID in `transferID`, `got_paid` has a row per transfer). In the panel `useAssistantUndo(chat.messages)` pushes one step per finished tool call (once per `toolCallId`) built by `stepFromChange` (`assistantUndoStep.js`, pure and unit-tested; no tool-to-resource table is needed, since the backend names the table); the top bar then reads "Undo add vendor". Recorded: vendors, envelopes (also deleted with a moved balance), envelope group renames, transactions, envelope transfers, Got Paid, net worth entries and items. Not recorded (no resource can undo them, see "Undo and redo", "Not covered"): accounts (an account's starting balance isn't a column) and added envelope groups. A new write tool on a table with an undo resource is wrapped the same way.
- **Frontend:** the top bar's `AssistantButton` shows only when the main layout loader's `GET /api/assistant` says enabled. `AssistantHost` (in `MainLayout`) lazy-loads `AssistantPanel` on first open and keeps it mounted, so the conversation survives closing the panel and navigating; a reload reopens the saved one (see "Saved conversations" below), and "New chat" starts a conversation with a new ID. From 600px the panel is a persistent right drawer beside the page, below that (`LIST_VIEW_BREAKPOINT`) a full-screen dialog. `useChat` (`@ai-sdk/react`) owns the conversation; MUI X Chat's `ChatBox` (`@mui/x-chat` alpha, imported from `#mui-x/chat`) only renders it, through the controlled `messages` (`toMuiMessages.js`); our own stop button replaces the send one while streaming, and `chat.error` is shown as an alert. A 401 opens the sign-in dialog (`notifySignedOut` in `utils/api.js`).
- **Providers and models (phase 4):** chosen in Settings > Assistant (`Pages/Settings/AssistantSettings.jsx`, `ProviderDialog.jsx`; `knownModelPrices.js` prefills prices for `claude-sonnet-5-5`, `claude-opus-5-5` and `claude-haiku-5-5` only). Tables `assistantProvider` (name, kind `anthropic` | `openai-compatible`, base URL, encrypted key) and `assistantModel` (name, label, prices per million tokens: input, output, cached input; all nullable), migration 011. Routes `/api/assistant/providers` (`Routes/AssistantProviders.route.js`; `GET` also says `canStoreKeys`; a body is read with `providerFromBody`, and its `models` list replaces the saved one, keeping the `modelID`s it names). The queries use `querySql`, not the `table*` helpers, so no SSE event carries the encrypted key. **Keys are write-only:** no response holds one, only `hasKey` and `providerKeyLast4`; `providerKey` in a body sets (string) or removes (null) it. They are encrypted with AES-256-GCM (`Assistant/secrets.js`, a random IV per key) under the master key `ASSISTANT_SECRET_KEY` (32 bytes in base64, `openssl rand -base64 32`, backend `.env`, never in the database; losing it means entering the keys again). Without it saving a key answers 400 ("Set ASSISTANT_SECRET_KEY to store keys."), while a provider with no key (Ollama) works. The e2e backend sets a test-only master key. `Assistant/model.js` lists the models (`loadModels()`: the `.env` one first, as id `env` under the read-only provider "From server settings", then the database ones by their `modelID` as text), `chooseModel()` takes the one the request's `modelID` names, else the first (a client can't name an unconfigured one), and `modelSettings()` builds it; the Anthropic-only provider options stay on the anthropic kind. With `ASSISTANT_PROVIDER=mock` every model answers from the scripted model, whatever its provider.
- **Saved conversations (phase 5):** table `assistantConversation` (migration 013), primary key (`userID`, `conversationID`), no auto-increment; the ID is the `id` `useChat` sends in every chat request (`conversationID()` in `db/queries/AssistantConversation.queries.js` allows up to 64 of `[A-Za-z0-9_-]`; a chat request without a valid one answers 400). The queries use `querySql` and are all scoped to `req.user.userID`, so another user's conversation answers 404; no SSE events. The chat route saves in `toUIMessageStream`'s `onEnd` (upsert of the messages as JSON; a new conversation's title is its first question, one line, at most 60 characters, and a later save keeps a renamed title). `Routes/AssistantConversations.route.js`: `GET /api/assistant/conversations` (`id`, `title`, `updated`, newest first), `GET/PATCH { title }/DELETE .../:id`. In the panel `ConversationMenu.jsx` (header's history button: a plain popover list to reopen, rename, delete; MUI X Chat's own list has no rename or delete) and `conversationChoice.js` (the open conversation's ID in `localStorage` under `assistantConversationID`). `AssistantPanel` holds `{ id, messages }` and gives both to `useChat`, so a new ID is a new chat starting from the saved messages; on first open it fetches the stored one and `setMessages`. Before showing saved messages it calls `markSeen` (returned by `useAssistantUndo`; `finishedChangeIds` in `assistantUndoStep.js`), so changes made earlier don't become undo steps again; a call still waiting for Approve isn't marked and is recorded when approved. API tests delete the conversation their chat calls save (`afterAll` in `specs/api.spec.js`).
- **Memory (phase 5b):** table `assistantMemory` (migration 014: `memoryID`, `userID`, `memoryKind` `preference|decision|goal|fact`, `memoryText` up to 500 characters, created, updated, `memoryConversationID`), the switch `user.userAssistantMemory` (on by default) and, on `assistantConversation`, `conversationSummary` plus `conversationSummaryCount` (the message count the summary covered). `db/queries/AssistantMemory.queries.js` uses `querySql`, all scoped to the user, and reads a note through `memoryFromBody(body, isNew)`; no SSE events. Tools in `Assistant/tools/memory.js`: `remember`, `update_memory`, `forget` and the read-only `search_memory` (notes plus conversations' titles and summaries, plain `LIKE` on the words of the query). **Tool flag `approval: false`** (only the memory writes): the tool is not `readOnly` (over MCP it still needs `budget:write`) but `toolApprovalFor` leaves it out, so it never waits for Approve; such a tool has no `summary` argument (the card title is "Remembered: <text>", `toMuiMessages.js`), isn't recorded for undo, and the test for write tools skips it. A tool's `ctx` now also has `userID` (the chat route, and MCP from the token's `sub`) and, in the chat, `conversationID`; every memory tool refuses when the user's switch is off, and the chat route leaves them out then and puts no notes in the prompt. `Assistant/memoryPrompt.js` (pure) builds the prompt section: the rules (what to remember, what never to store, update rather than duplicate, record advice the user turned down) and the notes with their IDs, at most 40 notes and about 4,000 characters, goals and preferences first, then the newest, with a line saying `search_memory` finds the rest. `Assistant/summary.js`: after a reply is saved (and memory is on) the chat route calls `summarizeConversation` in the background (`generateText` with the model the chat used); it runs only with no summary yet or at least 6 messages added since the last one (`needsSummary`), and a failure is logged and ignored. The mock model answers that call from `doGenerate` ("Mock summary of the conversation.") and `remember <text>` calls `remember` with kind `preference`. Routes `GET/PATCH /api/assistant/memory` (`{ enabled, notes }`; PATCH `{ enabled }`) and `PATCH/DELETE /api/assistant/memory/:id` (`Routes/AssistantMemory.route.js`); the Settings > Assistant loader fetches both, and `Pages/Settings/MemorySettings.jsx` is the "Memory" section (switch, notes with Edit and Delete). While a chat is empty the `ChatBox` `suggestions` prop shows starter prompts ("Monthly check-in", ...; a click fills the composer); `features.suggestions` is off once there are messages. Tests: `eb-backend/test/assistantMemory.test.js`, the API refusals in `specs/api.spec.js` ("assistant memory"), and the last test of `specs/interactions.spec.js`.
- **Model picker and usage (phase 4b):** the composer's toolbar slot holds `ModelPicker.jsx` (grouped by provider, hidden with one model; the choice is in `localStorage` under `assistantModelID`, `modelChoice.js`, read at each request). `toUIMessageStream` gets `messageMetadata`: at finish `{ modelID, usage: { input, output, cachedInput } }` (input includes the cached tokens; a reply continuing the last message after an Approve adds to that message's usage). The bubble shows "1,234 in · 321 out" under it (`MessageContentWithUsage` in `AssistantPanel.jsx`), the header the conversation's total and, if every reply's model has input and output prices, "≈ $0.03". All the arithmetic is in `eb-frontend/src/Assistant/usage.js` (a missing cached price counts cached tokens at the input price).
- **Environment (backend `.env`; never commit a key).** `ASSISTANT_PROVIDER` is one of:
  - `anthropic`: `ANTHROPIC_API_KEY`; `ASSISTANT_MODEL` optional (default `claude-sonnet-5-5`). Adaptive thinking and prompt caching are on.
  - `openai-compatible` (OpenAI, Ollama, Azure's v1 endpoint, ...): `ASSISTANT_BASE_URL`, `ASSISTANT_MODEL` (required), `ASSISTANT_API_KEY` (optional; Ollama needs none).
  - `mock`: the scripted model for the e2e tests (the e2e backend sets it); it answers for every model, including ones added in Settings.
  - Unset or incomplete: no model comes from the environment; the assistant is off unless a model is set up in Settings.
  - `ASSISTANT_SECRET_KEY`: the master key for stored provider keys (above).
  ```
  # Azure OpenAI: its v1 endpoint takes the key the same way as OpenAI;
  # the model is the deployment's name
  ASSISTANT_PROVIDER=openai-compatible
  ASSISTANT_BASE_URL=https://my-resource.openai.azure.com/openai/v1
  ASSISTANT_API_KEY=...
  ASSISTANT_MODEL=my-gpt-deployment
  ```
- **Tests:** the mock answers "accounts" with a `list_accounts` call and "vendors" with `list_vendors`, then says how many items came back ("boom" fails); "add vendor <name>" calls `create_vendor` and "delete vendor <id>" `delete_vendor` (the approval flow; "Done, the change was made." or, when denied, "Okay, I did not change anything."); everything else gets a canned line. The write tests are `assistant changes` at the end of `specs/interactions.spec.js`, a forged approval is refused in `specs/api.spec.js`. Each mock reply reports 5 tokens in and 5 out. Unit tests: `eb-backend/test/assistantModel.test.js`, `assistantSecrets.test.js`, `eb-frontend/src/Assistant/toMuiMessages.test.js`, `usage.test.js`; the provider and picker flow is the last test of `specs/interactions.spec.js`, the providers API (no inserts) is in `specs/api.spec.js`; API and page tests are tagged `@assistant` (`specs/api.spec.js`, `specs/pages.spec.js`, and the panel screenshots in `specs/responsive-screens.spec.js`). Don't assert on tool call IDs (they hold a timestamp).

### MCP server (part of the Budget assistant)

Plan and reasons: `docs/ai-assistant.md` ("MCP server"), spike: `docs/ai-assistant-oauth-spike.md`. Off unless `MCP_ENABLED` is set (then `PUBLIC_URL` is required); when off none of its routes exist. `GET /api/assistant` reports `mcp`, which shows Settings' Connected apps tab.

- **Pieces** (`eb-backend/Assistant/`): `mcp.js` (`/mcp`, stateless `createMcpHandler`, bearer gate `requireBearerAuth` with `expectedResource`, `makeVerifier` checks the ES256 JWT locally; `registerMcpTools` registers the whole tool registry: `readOnly` gives `readOnlyHint`, any other tool gets `scopeChallenge: requireScopes("budget:write")` and `destructiveHint` when `destructive`; `summary` is stripped before `run`; `ctx` is `{ sourceID: "assistant", today }` with `today` the server's local date, since an agent sends none), `oauth.js` (`oidc-provider` 9 at `/oauth`: PKCE, resource indicators with audience `${PUBLIC_URL}/mcp`, scopes `budget:read budget:write` and `offline_access`, client ID metadata documents and dynamic registration, 10-minute access tokens), `oauthAdapter.js` (MySQL adapter on the `oauthStore` table, migration 010), `oauthKey.js` (the ES256 signing key, made on first start and kept in `oauthStore`), `oauthRoutes.js` (`/api/oauth/*`, below), `mount.js` (`createMcpRouters()` and `startMcp()`).
- **A `budget:read` token** lists every tool but a write tool's call answers 403 `insufficient_scope`, which makes the client ask the user again with the larger scope (listing them is what lets the client learn it can).
- **Mount order** (`index.js`): `/mcp` and `/.well-known/*` (including `/.well-known/oauth-authorization-server/oauth`) before the session middleware (bearer only, never the cookie); `/oauth/*` after it; `/api/oauth/*` behind the `/api` gate. The three routers are empty until `startServer` fills them.
- **Consent** is an SPA page, `/connect/:uid` (`Pages/Connect`), so helmet's CSP needs no change: the provider's interaction URL points at it, `GET /api/oauth/interaction/:uid` returns the client name and scopes (or, for the provider's login step, `{ redirectTo }`, since the app's session is the sign-in), `POST .../confirm` and `.../abort` answer `{ redirectTo }`, which the page opens. The provider's `_interaction` cookie has path `/` (`cookies.short.path`) so those API calls receive it. Settings > Connected apps uses `GET /api/oauth/grants` and `DELETE /api/oauth/grants/:id` (refresh tokens end at once; an issued access token lives out its 10 minutes).
- **Proxy:** the frontend's nginx and the Vite dev server pass `/mcp`, `/oauth` and `/.well-known/oauth-*` to the backend with the real `Host` (Vite: `changeOrigin: false`, since the backend builds the OAuth URLs from it). SWAG needs the same; see `docs/ai-assistant.md`.
- **Connect Claude Code:** `claude mcp add --transport http budget https://<host>/mcp`, then `/mcp` in Claude Code to sign in.
- **Tests:** `eb-backend/test/mcp.test.js` (registration, verifier), `specs/api.spec.js` ("MCP server"), and one real flow in `specs/interactions.spec.js` with `@modelcontextprotocol/client` (authorize, consent click, token, tools, Connected apps, revoke).

### SSE (Server-Sent Events)

- Backend: `tableInsert()`, `tableUpdate()`, and `tableDelete()` in `db/db.js` emit events automatically via `sendEvent(event, triggeringSessionID)`, where `event` is `{ type, table, data }`. Routes pass `req.eventSourceID` through to query functions rather than calling `sendEvent` directly (the parameter keeps its old name; it is the ID of the tab that made the change)
- Frontend: Use `useSSEvents(tableApiRef, tableName, entityIdField, { isRemoved, fetchRow })` for DataGrid auto-updates. It merges insert and update events and removes the row for a `delete` event (a row in edit mode leaves edit mode first). Pass `entityIdField` (e.g. `"transactionID"`) for every grid: it matches incoming rows to existing ones and keeps their `gridRowID`. For soft deletes (Settings accounts and vendors), `isRemoved(eventData)` says an update means the row is gone, and `fetchRow(id)` supplies the full row when an update arrives for a row the grid doesn't hold (another session's undo bringing it back), since that event is only a partial row
- `MainLayout` owns the `EventSource` on `/api/events`; events skip the triggering tab to avoid echo (tabs of one browser share a session, so a session ID can't tell them apart), and received events trigger one router revalidation per burst (200 ms after the last event; grids apply each event at once through `useSSEvents`). The tab ID is a `crypto.randomUUID()` per page load (`src/utils/tabId.js`): `fetchWrapper` sends it as the `x-tab-id` header and the `EventSource` as `?tabId=`. `Middleware/eventSource.js` (mounted before the routes) sets `req.eventSourceID` to the header if it is a string of at most 64 characters, else `req.sessionID`; the events route stores the query value (same validation, same fallback) per client, and `sendEvent` skips the client whose ID matches. The value is client-supplied: use it only for echo-skipping. Events from `tableInsert`/`tableUpdate`/`tableDelete` are sent as soon as they run, except when given a `transactionWrapper` connection: those wait for the commit and are dropped on a rollback

### DataGrid

- Current UI dependencies are Material UI 9.5.0 and MUI X 9.18.0 (confirm `package.json` and `yarn.lock` before applying version-specific guidance). All `@mui/x-*` packages must resolve to the same version (check `yarn why @mui/x-internals`); two copies of the grid break its context, so bump them together.
- **MUI X plan:** the app uses MUI X Premium (Data Grid Premium, Date Pickers Pro and Charts Premium) only. Community support was removed; the `mui-x-community` branch keeps the last version where the app could switch to the free packages (`VITE_MUI_X_PLAN`, `yarn test:community`, `-community` baselines), so start from it if the app ever has to go back. Use Premium-only features (formulas, aggregation, row grouping, list view, `ChartsDataProviderPremium`, ...) directly.
  - `vite.config.js` aliases `#mui-x` to `src/MuiX/` (`dataGrid.js`, `datePickers.js`, `charts.js`, `gridBulkEdit.js`, `license.js`). Import everything from those modules (`import { useGridApiRef } from "#mui-x/dataGrid"`), never from `@mui/x-*` directly; each re-exports its whole package.
  - Premium's `DataGrid` export is a stub that throws; `#mui-x/dataGrid` exports `DataGridPremium` under the name `DataGrid`, which `StripedDataGrid` renders.
  - Pro and Premium grids do not paginate unless given `pagination`; `StripedDataGrid` passes it so every grid keeps its footer. Keep passing it, and the existing `autoPageSize` usages, as they are.
  - The app keeps Premium's default UI for now: a pivot button and an Excel entry in the export menu on the default toolbar (only the Dashboard grid uses it; grids with their own `slots.toolbar` are unchanged; MUI's undo and redo are off, see "Undo and redo"), draggable column headers, and extra column menu items (pinning, row grouping, aggregation, pivot).
  - **License key:** set `VITE_MUI_LICENSE_KEY` (in `eb-frontend/.env`, never committed) and `src/MuiX/license.js` calls `LicenseInfo.setLicenseKey()` before the first render. Without a key Premium still works, but the grid shows a watermark and the console gets a `console.error` ("MUI X: Missing license key").
  - In development the license check also sends an anonymous telemetry event to `x-telemetry.mui.com`; opt out with `muiXTelemetrySettings.disableTelemetry()` (exported by `@mui/x-license`) or `globalThis.__MUI_X_TELEMETRY_DISABLED__ = true`. The e2e fixture sets the global.
  - The Premium build adds about 1.3 MB of JavaScript, mostly `exceljs`, which is only fetched for Excel export but is still precached by the service worker.
- Use MUI X Data Grid v9 with custom columns from `Components/CustomColumns/`
- Custom edit cells in `Components/CustomEditCells/`
- Use `StripedDataGrid` wrapper for striped rows
- **Row selection and bulk delete** (on Transactions and Envelope Transfer; plan in `docs/feature-plans.md`): give the grid `checkboxSelection` and `checkboxSelectionVisibleOnly` (the header checkbox then selects the visible page only) and keep `disableRowSelectionOnClick`. Put `Components/DeleteSelectedButton.jsx` in the toolbar: hidden with no selection, a confirm dialog, props `onDelete(rows)` (async; throw and nothing is removed), `onError`, `itemName`/`itemNamePlural`, `undoable`; it clears the selection after a delete. It also opens the dialog on Delete or Backspace in a focused cell while rows are selected (a capture listener on the grid; not in a row being edited, and with nothing selected the keys keep MUI's clear-and-edit). For `onDelete` use `utils/deleteGridRows.js`: `deleteGridRows(rows, { apiRef, history, getRowId, isNewRow, removeMany, onChange })` sends one bulk request for the saved rows, records one `recordDeleteMany` step, stops edit mode on edited rows, removes the rows and calls `onChange` once. Backend: the table's `DELETE` takes `{ ids }` (validated with `parseIdList`) as well as `{ id }`, and deletes them with `tableDeleteMany` from `db/db.js` (one `transactionWrapper`, all or nothing, 400 if an ID is missing). `calcTableWidth` in `StripedDataGrid` adds the checkbox column (50px + 2) when `checkboxSelection` is set.
- **Bulk edit: fill handle and paste** (Transactions, desktop only; code in `src/MuiX/gridBulkEdit.js`, parsers in `Components/CustomColumns/pastedValueParsers.js`, plan in `docs/feature-plans.md`, prototype findings in `docs/prototype-fill-handle.md`): cell ranges, dragging the fill handle, Ctrl+D (down), Ctrl+R (right) and Ctrl+V. To adopt it in a grid that already has `useUndoGrid`:
  1. `const bulkEdit = useGridBulkEdit(apiRef, history, { getRowId, isNewRow, onChange, onMessage })` (`onChange` refreshes dependent data, `onMessage` is `setSnackbar`), spread `{...bulkEdit.gridProps}` on the grid and wrap the grid's save: `processRowUpdate={bulkEdit.processRowUpdate(async (newRow, oldRow) => savedRowOrOldRow)}`. The wrapper replaces the `revalidate()` and `history.recordSave()` calls of the old `processRowUpdate` (a single edit still records one step and calls `onChange`; a fill or paste records one `history.recordSaveMany(pairs)` step and calls `onChange` once). `StripedDataGrid` hands `onProcessRowUpdateError` to the page when it sets one.
  2. Give every editable column a `pastedValueParser` (the grid serialises a cell with its `valueFormatter` and gives that text to it; fill and paste skip `preProcessEditCellProps`, so the parser enforces the edit cell's rules). `dateColumn`, `currencyColumn` and `categoryColumn(...)` already carry theirs; use `optionPastedValueParser({ options, idField, nameField, required, isAvailable })` for other ID columns, `booleanPastedValueParser()`, `textPastedValueParser`. A parser returns the value the edit cell would produce (a Luxon `DateTime` for dates, IDs for options, 0/1 for flags) or calls `rejectPastedValue(colDef, "reason")` (`utils/pasteRejections.js`) and returns `undefined`; the hook turns those into one snackbar ("3 values didn't apply: Envelope not found (2), ..."), together with rows that failed to save and pasted rows that don't fit on the page.
  3. The save for a row must send `null` (not omit the field) to clear a value, and PATCH, POST and the undo `save` must all take the same row shape.
  - It is on only with a fine pointer and a screen of `md` width or more (`useBulkEditAvailable`); elsewhere `gridProps` is empty and the grid is unchanged, with no cell selection or fill handle (touch needs another solution).
  - Rows are saved by the existing per-row PATCH, in parallel, one request per changed row; unchanged rows are skipped. There is no bulk endpoint: it would only add all-or-nothing saving (an undo applies its rows one by one and puts the finished ones back on a failure), at the cost of intercepting MUI's per-row `processRowUpdate`. Other open tabs get one SSE event, and so one revalidation, per row.
  - Fill and paste only reach the rows of the current page (MUI's limit; with `autoPageSize` the page is as tall as the window). A paste of more rows than fit says so; a drag cannot leave the page.
  - Rows being edited and new unsaved rows in a range are skipped with a message. Checked rows (bulk delete) are not a paste target: pasting several values with rows checked and no cell range is cancelled with a message (MUI would give them to the checked rows in an arbitrary order); a paste onto a range, fill and Ctrl+D ignore checked rows. Delete and Backspace are unchanged: with rows checked `DeleteSelectedButton` opens, otherwise MUI starts editing the focused cell with an empty value (it does not clear a range).
  - `StripedDataGrid` hides the fill handle on a cell that is being edited.
- Auto-update via `useSSEvents` hook with `tableApiRef.current.updateRows()`
- Pass `showToolbar` whenever a grid should display its toolbar, including when providing a custom `slots.toolbar`.
- Compose custom toolbars with X `Toolbar` and `ToolbarButton`; use `ToolbarButton` for toolbar actions so keyboard roving focus works. When rendering a Material `Button`, spread the render props and call its supplied `onClick` before the action handler.
- Use the `QuickFilter`, `QuickFilterTrigger`, `QuickFilterControl`, and `QuickFilterClear` components instead of deprecated `GridToolbarQuickFilter`. Keep filters collapsed by default when matching the compact search-icon control. Give the trigger, input, and clear button accessible names.
- When customizing `QuickFilterControl`, render Material `TextField` through its `render` prop and map the control ref to `inputRef`; putting the ref on the TextField root does not focus the input. Forward Quick Filter `slotProps` and put the input's accessible name in `slotProps.htmlInput`.
- Use `ExportCsv` for CSV export. The default toolbar has no density selector (removed in MUI X v8); for a custom density control, use the grid's `density` value with a controlled selection component.
- `getActions` is deprecated (since MUI X 8.19). Define action columns with `renderCell` and wrap `GridActionsCellItem` children in `GridActionsCell`. Since v9, visible action items are plain buttons (role `button`), so their labels are part of the row's accessible name; only the "more" popup uses `menu`/`menuitem`.
- Since v9 the column header row has its own `rowgroup`; to find the first data row, filter rows that contain a `gridcell`.
- Keep non-primitive Data Grid props stable. In particular, define static `columns` outside the component or memoize dynamic definitions with stable dependencies; recreating columns can cause unnecessary renders and reset column widths or order. Keep `slots` and `initialState` stable where practical.
- `@mui/material/Grid` is the current Grid API: use `size={{ xs: 12, lg: 3 }}` rather than legacy `item xs={12} lg={3}`. Put layout styling such as `gap`, `alignItems`, and `maxWidth` in `sx`. Grid no longer accepts `direction="column"` (v9); stack vertically with `Stack`. Import `GridLegacy` only when maintaining an intentional legacy layout.
- References: [Toolbar](https://mui.com/x/react-data-grid/components/toolbar/), [Quick Filter](https://mui.com/x/react-data-grid/components/quick-filter/), [Data Grid performance](https://mui.com/x/react-data-grid/performance/), [v9 migration](https://mui.com/x/migration/migration-data-grid-v8/), [Grid migration](https://v7.mui.com/material-ui/migration/upgrade-to-grid-v2/).

- **List view on phones** (on Transactions, the pilot, Envelope Transfer, `Pages/CatTransfer/Transfer*.jsx`, the Dashboard, `Pages/Dashboard/Envelope*.jsx` (its envelope dialog's "Move money here" opens `TransferEditDialog` without a grid), and the Net Worth entries, `Pages/NetWorth/NetWorth*.jsx`; plan and per-grid card ideas in `docs/feature-plans.md`): below 600px (`LIST_VIEW_BREAKPOINT` in `Hooks/useListView.js`, the Material UI `sm` breakpoint) a grid shows MUI X's list view, one card per row, and rows are added and edited in a full-screen dialog (list view has no inline editing, no column headers and no column-based toolbar panels). The same grid stays mounted, so `useSSEvents`, `updateRows`, undo history and paging keep working. To adopt it in a grid:
  1. `const { isListView, gridProps } = useListView(listViewColumn, { onRowClick, onCellKeyDown })` and spread `{...gridProps}` on the grid (it is `{}` on wider screens, so nothing changes there; never pass `listView={false}` or other props as `undefined`, which overrides MUI's defaults). `listViewColumn` is a constant `{ field: "listColumn", renderCell: ({ row }) => <Card row={row} /> }` (`Pages/Transactions/transactionListViewColumn.jsx`; keep it out of the card's file, which fast refresh wants to export components only). Row height is the hook's `LIST_VIEW_ROW_HEIGHT` (68, times the density factor). Give the card's root `height: "100%"` (so its lines sit in the middle of the row) and `px: LIST_VIEW_CARD_PADDING`, and the toolbar `px: LIST_VIEW_TOOLBAR_PADDING` in list view (both from the hook's module): card text and toolbar icons then start 15px inside the grid, in line with the balances panel above it. The card reads the names it shows from the loader's maps (`useLoaderData()`), see `Pages/Transactions/TransactionCard.jsx` (title and amount, then details and a chip). `StripedDataGrid` gives a grid in list view the full width (no column widths to size it by). Rows of different kinds can differ in height through `getRowHeight` in the hook's extra props (the Dashboard's group headings are 36px); its toolbar, `sx` and row click go there too. Keep what the card says in a pure function with unit tests, like `transactionCardText.js` (title: vendor, else memo, else envelope; details: date first, then envelope and account).
  2. Turn selection off in list view (`checkboxSelection={!isListView}`; bulk delete stays a desktop and inner-screen feature), set the initial sort for it (list view has no headers to click: Transactions starts sorted by date, newest first) and give the toolbar `Components/ListViewSortControl.jsx` (`options: [{ label, field, sort }]`, ticks the current sort model) instead of the Columns and Filters buttons.
  3. The toolbar's Add opens the dialog empty instead of adding an inline row; a tapped card (`onRowClick`, and Enter on a focused cell) opens it with the row.
  4. The dialog is `Components/RowEditDialog.jsx`, a generic shell (title at the top, fields as children, optional Delete below them, Cancel and Save in a bar at the bottom within thumb reach; while an on-screen keyboard is open the dialog fits the visual viewport, so the bar sits just above the keyboard): `onSave()` and `onDelete()` are async, the dialog closes when they resolve (not when `onSave` returns `false`, the owner's own field errors), and a thrown error stays as an alert. Mount it only while open, so the owner's field state starts fresh. `Pages/Transactions/TransactionEditDialog.jsx` is the example: it keeps the field values, validates them with the grid cells' rules, saves through the page's `saveTransactionRow`, updates the grid with `apiRef.current.updateRows`, records undo (`history.recordSave(savedRow, originalRow)`; for a new row give the grid row `newRow: false`, which keeps the green "new row" tint as on the desktop grid, and call `history.recordSave(gridRow, { newRow: true })` after `updateRows`, which records the "created" step) and calls `onChange` (revalidate, once). Deleting goes through the page's own delete function (`history.recordDelete`). Give an `Autocomplete` a `value` object that stays the same between renders (`Hooks/useStableOption.js`): it replaces what is typed in its field with the selected name whenever `value` is a new object, and the loader's options are new objects after every revalidation. Amounts use `Components/AmountField.jsx` (formulas, a sign flip button, `parseAmount` from `utils/amount.js`); dates use `DatePicker` from `#mui-x/datePickers` (MUI picks the modal or the popover picker from the pointer type; the tests see the popover).
  5. `Transactions.jsx` needs only: the hook and its spread, `dialogRow` state (`undefined` closed, `null` new, else the row), the toolbar's `isListView`, and the dialog element at the end.
  6. Not covered in list view yet: Split (a row action; use the desktop or inner grid), bulk delete, the Columns and Filters panels. List view's quick filter, Add, Undo/Redo and CSV export work as on the grid.

### Undo and redo

One history for the whole app (plan and reasons: `docs/global-undo.md`), in `src/Undo/`, kept while moving between pages. The Undo and Redo buttons are in the top bar (`Undo/UndoTopBarButtons.jsx`, tooltips name the step: "Undo edit transaction") and Ctrl+Z, Ctrl+Shift+Z and Ctrl+Y work anywhere except in a text field (the browser's own undo), in a modal dialog, or where a grid already handled the key. After a step the loaders are revalidated once and the snackbar says what happened ("Undid: delete 3 transactions"); the page doesn't change. `StripedDataGrid` sets `historyStackSize={0}`, which turns MUI's own history off for every grid.

- `undoStack.js` (plain module, read with `useSyncExternalStore`): `push(step)`, `undo()`, `redo()`, `clear()`, `dropStale(event)`, at most 50 steps, one step at a time (a call while one runs does nothing). A step that fails (network, 5xx) stays for a retry; one the server refuses with a 4xx is dropped with a message. Unit tests are beside it.
- A step is data: `{ resource, kind, data: { entries } }`, with kinds `edit`, `create` and `delete`; a fill, paste, bulk delete or Got Paid is one step with several entries, applied all or nothing (a failure part-way puts the finished rows back). An edit stores only the fields it changed (dates compared normalised: a Luxon `DateTime` equals its ISO date string) plus a snapshot of the saved row, and undo starts from the open grid's current row, so nothing else is overwritten.
- **A resource** is one table: `Undo/resources/<table>.js` holds the page's API functions (moved out of the page) and `defineUndoResource(table, { idField, ignoreFields, save, restore, remove, removeMany?, labels: { one, many } })`; `save(row)` PATCHes, `restore(row)` POSTs the row back under its old ID (the backend's POST must accept it; an ID in use is refused with 400), `remove(row)` DELETEs, `removeMany(rows)` is one all-or-nothing request. The name is the table's name in SSE events (`categoryTransfer`, `netWorth`, ...). Register it by importing the file in `resources/index.js`, which `src/index.jsx` imports at start: pages load lazily and a step must run while its page isn't open. Registered: transaction, categoryTransfer, netWorth, account, vendor, category, catGroup, netWorthCategory, accountNetWorth.
- **A grid** calls `const history = useUndoGrid("transaction", apiRef, { getRowId, isNewRow })`. While mounted it shows undone and redone rows (update, re-insert at the old index, remove, focus); with the page closed nothing needs showing, since rows are fetched when a page opens. The page records what the user did, after it was saved: `history.recordSave(savedRow, originalRow)` from `processRowUpdate` (an edit, or a new row's first save), `recordDelete(row)` just before a saved row is removed, `recordDeleteMany(rows)` before several are (`deleteGridRows`), `recordSaveMany(pairs)` after a fill or paste (`useGridBulkEdit`), `recordAdd(rows)` after several saved rows were added at once (Got Paid). Unsaved new rows are skipped. Pages pass no `onChange` or `onError` for undo: the top bar revalidates and reports errors.
- Give the grid its own rows: `const [tableData] = useState(loaderRows)` and `rows={tableData}`, kept current with `updateRows` (saves, deletes) and `useSSEvents` (other sessions); don't pass the loader's rows straight to `rows` (a revalidation that started before an undo could put the old row back). Where loader data must reach the grid (Net Worth re-applies it when its items change), use `apiRef.current.setRows`. For a large table also keep the rows out of revalidation: the page module exports a `rowsLoader` next to its `loader`, `Routes/index.jsx` puts it on a parent route with `shouldRevalidate: keepRows` and an ID from `routeIds` (`Routes/routes.jsx`), and the page is that route's index child, reading the rows with `useRouteLoaderData(routeIds.…)` and the lookups with `useLoaderData()`. Rows that arrive after load (Got Paid, SSE inserts) are appended, so a paged grid sorted only by `newRow` would show them last: Envelope Transfer gives its hidden `newRow` column a `sortComparator` that orders like the server (date, then ID, newest first, new rows on top).
- **Other tabs' changes:** `MainLayout` passes every SSE event to `dropStale`, which removes only the steps touching that table and ID (the event's `data[idField]`; soft deletes count). A reconnect of the event stream may have missed events, so it clears everything, and so does signing out or the session expiring. The history isn't kept across a reload. Later: a 409 check in the backend would make that safe.
- **Own step kinds:** an action that isn't a plain row change adds a kind to its resource: `kinds: { split: { verb, undo(resource, data), redo(resource, data), touches(data) } }`. `data` is whatever the page pushes (`push({ resource, kind: "split", data })`); `verb` names it in labels ("Undid: split transaction", plus a count if `data.entries` exists); `touches(data)` returns `[{ table, id }]` with server IDs, so `dropStale` drops the step when another session changes any of those rows, in any table. A kind may use the row helpers `editRows`, `restoreRows` and `removeRows` from `undoResources.js` and must be all or nothing (put back what it did if a later part fails). Examples: `split` in `resources/transaction.js` (the original's amount halved plus a new row, saved at once, one step) and `deleteMoved` in `resources/category.js` (an envelope deleted with its balance moved to Available to Budget; the `DELETE category` response carries `transferID`, undo restores the envelope and deletes that transfer, redo deletes the envelope again, which makes a new transfer whose ID the step takes over).
- **Covered:** edits, deletes, added rows, bulk edits and bulk deletes and Got Paid on Transactions, Envelope Transfer, Net Worth entries, Accounts, Vendors and Budget Config's envelopes (also the delete that moves the balance), a split on Transactions, group renames (the `catGroup` resource) on Budget Config and the Dashboard, and the Dashboard's envelope edits, adds and deletes (grid and phone dialog; its rows have a stable `gridRowID`, the grid's `getRowId`) and "Move money here" (no transfer grid is open, so it records `push({ resource: "categoryTransfer", kind: "create", ... })` itself and the top bar's revalidation refreshes the balances). The Net Worth settings (an item's add, edit and delete; an account's "in net worth" switch, the `accountNetWorth` resource, since `account` saves a whole row) record `push(...)` steps themselves, since the dialog is no grid; a deleted item comes back under its old ID (the POST takes `netWorthCatID`; an item only marked deleted is un-deleted). The budget assistant's changes are steps too (see "Budget assistant"). **Not covered:** added groups (the API can't delete a group), and anything else that changes rows without these recorders.
- Adding a page: a resource file (above), `useUndoGrid` and the recorders, tests in `specs/interactions.spec.js` using the top bar's buttons, and re-recorded snapshots (`yarn test:update`).

### MUI X Charts

- Import charts from `#mui-x/charts` (see "MUI X plan" under DataGrid). On Premium it re-exports `@mui/x-charts-premium` plus the Community exports its entry point leaves out (`ChartsWrapper`, `ChartsContainer`, ...). `@mui/x-charts-premium` includes everything in `@mui/x-charts-pro`, but is not a strict superset of either entry point. Premium also keeps the Community `ChartsDataProvider`: `ChartsDataProviderPremium` drops the keyboard navigation plugin from its defaults, which removes the chart's `status` region and keyboard focus. Use it by name, and check keyboard navigation, where a chart needs Premium features.
- Use the `Charts*` component names (`ChartsContainer`, `ChartsDataProvider`); the old `Chart*` names were removed in v9. Use `ChartsContainer` when all children are SVG chart elements.
- Since v9 the chart SVG is `aria-hidden` (a `status` region handles keyboard navigation), line series' legend items show their mark shape, and the tooltip renders inside the chart container.
- `ChartsLegend` is an HTML component. When a chart includes a legend, compose `ChartsDataProvider`, `ChartsWrapper`, `ChartsLegend`, and `ChartsSurface`, keeping the legend inside the provider but outside the SVG surface. Use `ChartsWrapper`'s `legendPosition`, `legendDirection`, and `hideLegend` for layout; `hideLegend` only changes the layout, so also stop rendering `ChartsLegend` to hide it.
- `ChartsLegend.direction` accepts `"horizontal"` or `"vertical"`; it is not a CSS `flex-direction` value. Long horizontal legends can consume the chart's drawing width, so check the SVG's rendered dimensions.
- A responsive chart needs a parent with intrinsic dimensions; otherwise provide `width` and `height`. Treat MUI's missing chart width/height console errors as layout defects, not harmless warnings.
- References: [Charts composition](https://mui.com/x/react-charts/composition/), [v9 migration](https://mui.com/x/migration/migration-charts-v8/).

### Material UI 9 Components, Text Fields and Slots

- Material UI 9 removed system props. Styling props such as `mt`, `p`, `display`, `alignItems`, `justifyContent`, `maxWidth` or `fontWeight` must go in `sx` on `Box`, `Stack`, `Typography`, `Grid`, `Link` and `DialogContentText`; otherwise they reach the DOM (React warns) and are ignored. This includes Typography props passed through slots, such as `ListItemText` `slotProps.primary`.
- `Typography`'s `color` prop takes a palette name (e.g. `"success"`) or a CSS color. Theme paths such as `"success.light"` (returned by `getCurrencyColour`) only resolve inside `sx`.
- Button-like components (`Button`, `IconButton`, `ListItemButton`, `MenuItem`, `Tab`, ...) rendered with `component={Link}` or another non-button element need `nativeButton={false}`. `Tab` must be inside `Tabs`, and `MenuItem` inside `Menu`/`MenuList`/`Select`, or they throw.

- For `TextField`, pass input-component props through `slotProps.input` and native input attributes through `slotProps.htmlInput`. The old `InputProps`, `inputProps`, and `InputLabelProps` props were removed in v9.
- Since v9, Autocomplete `renderInput` params provide `slotProps.input`, `slotProps.inputLabel`, and `slotProps.htmlInput` (no more `InputProps`/`inputProps`/`InputLabelProps`). Merge them into the TextField's `slotProps`, preserving refs, event handlers, and adornments, as `AutocompleteEditTextField` does.
- Customize a Date Picker's TextField through picker `slotProps.textField`; use nested TextField `slotProps` for input customization.
- For `ListItemText`, use `slotProps.primary` and `slotProps.secondary` instead of `primaryTypographyProps` and `secondaryTypographyProps`.
- `Tooltip` accepts `title`, not typography props. For aligned or otherwise styled tooltip copy, pass a `Typography` element as `title` rather than forwarding typography props to the trigger.
- Icon-only controls need an accessible name via `aria-label` (for example, month navigation and quick-filter trigger/clear buttons).
- Keep `react-is` aligned with the exact React version. This workspace pins `react-is` to `19.3.1` (matching React 19.3.1) using Yarn `resolutions` to avoid React element validation mismatches; update the pin whenever React changes.
- References: [Material UI v9 upgrade guide](https://mui.com/material-ui/migration/upgrade-to-v9/), [Autocomplete custom input](https://mui.com/material-ui/react-autocomplete/#custom-input), [Date Picker custom field](https://mui.com/x/react-date-pickers/custom-field/). Picker `slotProps.textField` takes `PickersTextField` props, with input props nested under `slotProps.textField.slotProps`.

### Database

- MySQL via `mysql2` with pooling
- Migrations: Numbered SQL files in `db/migrations/` (e.g. `005-description.sql`) - also increment `schemaVersion` in `db.js`, which only gates whether migrations run. Applied migrations are tracked by filename number in the `migrations` table, and views/procedures are recreated after migrations run (only then: a change to `createViews.sql` or the procedures needs a migration, even an empty one like `006-accountBalancePendingOnly.sql`, to reach existing databases)
- Auto-creates schema, views, procedures on first connect
- Use `transactionWrapper()` for multi-query operations (account create, update and delete each run in one); `querySql`, `tableInsert`, `tableUpdate` and `tableDelete` take its connection as their last argument
- Validate row IDs with `parseId(value, message)` from `utils/common.js` (a positive integer, or a string of digits; 400 otherwise)

### Authentication

- Passkeys via `@simplewebauthn/server` (`Services/passkey.service.js`) and `@simplewebauthn/browser` (`Pages/Login/`)
- Legacy credentials fall back to `passport-fido2-webauthn` when the passkey options response returns `legacy: true`; Passport also manages the session (`req.login`)
- Any 401 from `fetchWrapper` (so loaders too), except the `login/*` and `register/*` calls, runs the handler `MainLayout` registers with `setSignedOutHandler` (`utils/api.js`): it opens the sign-in dialog, which closes the event stream, and signing in revalidates the page the user was on. A refused event stream asks `/api/user`, whose 401 does the same. The route `Error` page renders nothing for a 401
- MySQL-backed sessions with 1-week cookie max-age
- All `/api/*` routes gated by `req.isAuthenticated()` middleware
- Public routes in `Auth.route.js` (mounted before the auth gate): `/api/login/passkey/{options,verify}`, `/api/register/passkey/{options,verify}`, legacy `/api/login/public-key` and `/api/login/public-key/challenge`, and `POST /api/logout`
- The session cookie is `sameSite: "lax"` and `secure: "auto"` (HTTPS only when the request came in over HTTPS), and the backend parses JSON bodies only: no `urlencoded` or multipart parser, since those are what another site's form can post without a CORS preflight. Keep state-changing routes off `GET`

### Environment Variables

**Backend (.env):** `PORT`, `CORS_ORIGIN` (comma list), `SESSION_SECRET`, `MYSQL_*` keys, `NODE_ENV=development` for morgan logging; optional `RATE_LIMIT` (requests per IP per 15 minutes, default 5000; the e2e backend sets 100000); optional `ASSISTANT_*` and `ANTHROPIC_API_KEY` (the budget assistant, see "Budget assistant"; off when unset); optional `MCP_ENABLED` (any value turns the MCP server on) with `PUBLIC_URL` (the app's public origin, `https://host`, required then; `OAUTH_REGISTRATION_LIMIT` is the dynamic registrations per IP per hour, default 30); optional `WEBAUTHN_RP_ID` (defaults to the first `CORS_ORIGIN` hostname) and `WEBAUTHN_RP_NAME` (defaults to `Envelope Budget`)
**Frontend (.env):** `VITE_APP_BACKEND_URL`, `VITE_APP_BACKEND_PORT`, `VITE_APP_PORT`; optional `VITE_MUI_LICENSE_KEY` (MUI X license key; never commit one, and like any `VITE_` variable it ends up in the bundle)
**Root (.env):** Used by the docker-compose files (`VITE_APP_PORT`, `BACKEND_PORT`, `MYSQL_*`, etc.); they also pass `VITE_MUI_LICENSE_KEY` to the frontend image build as a build arg (optional)

### File Organization

```
eb-backend/
  Routes/           - Express route definitions
  db/queries/       - Database query modules (mirror Routes/)
  Middleware/       - Express middleware
  Services/         - Business logic (auth, passkey, passport)
  utils/            - Utilities (ApiError, common.js)

eb-frontend/
  src/
    Components/     - Reusable UI components
    Pages/          - Route page components
    Routes/         - Route definitions and loaders
    Context/        - React context providers
    Hooks/          - Custom React hooks
    Layout/         - Layout components (MainLayout owns the SSE connection)
    MuiX/           - MUI X modules, imported as #mui-x/*
    Theme/          - MUI theme
    Assets/         - Static images
    utils/          - Utilities (api.js, common.js)

tests/
  specs/            - Playwright specs (pages, interactions, login, responsive layout and screens)
  support/          - Shared fixture, passkey helpers, fixed clock, config, device sizes
  fixtures/         - seed.sql test data
  screenshots/      - Baseline screenshots and ARIA snapshots
```

### When Adding Features

1. **Backend**: Create route in `Routes/` (export it from `Routes/index.js`), matching queries in `db/queries/` (export from `db/queries/index.js`); use the `table*()` helpers with `req.eventSourceID` so SSE events are emitted
2. **Frontend**: Create page in `Pages/`, add route in `Routes/`, use `fetchWrapper` for API calls
3. **Components**: Follow MUI patterns, use existing custom columns/edit cells as templates
4. **Testing**: Put each check in the fastest layer that can make it (see "Which test goes where" under End-to-End Tests): unit tests for pure logic, `specs/api.spec.js` for what the API accepts and refuses, the other specs for what needs a page. Extend `fixtures/seed.sql` for new pages or behavior

### End-to-End Tests

- **Which test goes where.** Use the fastest layer that can make the check, and run that layer while working:
  - **Unit tests** (`yarn test` in `eb-backend` and in `eb-frontend`, milliseconds): pure functions, e.g. `utils/pickColumns.js`, the ID and date parsers and `errorHandler` in the backend (`eb-backend/test/`, Node's built-in runner, `node:assert/strict`), `utils/common.js` in the frontend (`common.test.js` beside it, Vitest; import `test`/`expect` from `vitest`). No database, server or browser; a module that needs one doesn't belong here.
  - **API tests** (`yarn test:api` in `tests`, `specs/api.spec.js`, project `api`): what a route accepts and refuses, with the `request` fixture and the saved session, straight to the backend. They must leave the data as they found it and must not insert rows, not even ones they delete again or inserts the database refuses (each uses up an auto-increment ID, and `interactions` runs afterwards on the same database). In a full run `api` runs after the read-only projects and before `interactions`.
  - **Page tests** (the other specs): what needs the UI, a second session, or data made by an earlier test. Don't add a page test for a rule the API or a unit test can check.
  - Before a push still run `yarn test` in `tests` (everything); the two unit suites are not part of it, so run them too.
- `tests/playwright.config.js` starts a fresh in-memory MariaDB 12.0.2 container (`eb-test-mysql`, port 13306; the same version as the dev and prod database, whose strict mode rejects values MySQL accepts, e.g. a timestamp with an offset in a `DATE` column), the backend (13003) and the Vite dev server (13000), so tests can run alongside a dev environment. `TEST_PORT_OFFSET=N` (default 0) shifts the three ports by N and suffixes the container name, `.auth`, `.preview-dist`, `test-results` and `playwright-report` with `-N`, so two checkouts (or two runs) can run the suite at the same time: e.g. `TEST_PORT_OFFSET=10 TEST_WORKERS=2 yarn test`. Memory is the limit (each run is a MariaDB, a backend, Vite and up to `TEST_WORKERS` Chromiums), so use fewer workers when running two. Use a different offset per checkout; two runs with the same one would clash. The dev server is used because React and MUI only report prop, key and deprecation problems in development builds.
- "Today" is pinned to `TEST_NOW` (2022-12-20) in `support/config.cjs`: in the browser via `page.clock`, and in the backend via the `support/fixed-clock.cjs` preload (Luxon and the database's `NOW()`/`CURDATE()`). `fixtures/seed.sql` is dated around it.
- Import `test`/`expect` from `support/test.js`. It fails a test on uncaught page errors, any `console.error`, or an `/api` response of 400 or above. Use the `allowedProblems` regex option for expected ones and comment why.
- Projects run in two phases. After `setup` (seed, register the only user and save its passkey and session), the read-only projects run side by side on `TEST_WORKERS` workers (default 4; `TEST_WORKERS=1` on a busy machine): `pages` (key values, exact ARIA snapshot and screenshot per page; fully parallel), `screens-*`, `layout-*` and `login`. `interactions` (edits; serial in one worker) starts only when all of them are done: it edits the data (SSE would revalidate pages still open elsewhere), and it and `login` both sign in with the saved passkey, whose signature counter must keep increasing. A test that loads many pages needs `test.slow()`, since the 30s timeout is tight when workers share the CPU.
- Every test carries a tag (the `tag` option of `test()` and `test.describe()`, so titles and snapshot names don't change) for the page it covers: `@dashboard`, `@transactions`, `@envelope-transfer`, `@net-worth`, `@account-reports`, `@settings`, `@login`, `@assistant` (the budget assistant's panel, API and screenshots), `@mcp` (the MCP server and its OAuth flow; the e2e backend runs with `MCP_ENABLED`, so Settings has a Connected apps tab), `@layout` (navigation, top bar, error page; every check in `responsive-layout.spec.js` also has it). A test may have several; give new tests one. `TEST_TAGS` runs only the tests with one of the given tags, joined with `|` or `,` (`TEST_TAGS='@transactions|@net-worth'`). It filters every project except `setup`, so dependency projects are filtered too (the CLI's `-g` doesn't do that). Use it after changing one page; the `interactions` tests run in file order and each starts from the previous one's state (e.g. the net worth ones build on each other, and "net worth settings" is part of `@net-worth`), so tag a test with its page only if every earlier test of that page it needs carries the tag too. Run `yarn test:quick` for changes that touch several pages and `yarn test` before a push.
- Responsive coverage runs before `interactions`, one project per screen size from `support/devices.cjs` (touch sizes use `isMobile` and `hasTouch`; every project renders at a device pixel ratio of 1 because layout only depends on CSS pixels):
  - `layout-<device>` (`specs/responsive-layout.spec.js`, all 7 sizes: phone-360, cover, tablet, inner, laptop, desktop and desktop-max, which cover every MUI breakpoint and the app's own 600, 1050 and 1200px ones) checks that each page doesn't scroll sideways, that charts keep a usable size, and that every page is reachable from the navigation. Failing checks caused by a real layout defect are listed in `KNOWN_DEFECTS` at the top of the spec and run as `test.fail()`; remove the entry when a fix makes the check pass.
  - `screens-<device>` (`specs/responsive-screens.spec.js`, cover 480×1120, inner 875×971 and desktop 1986×1127) holds screenshot baselines under `screenshots/responsive-screens.spec.js/<device>/` for every page and the main overlays (navigation, envelope balances, dialogs, a row in edit mode). Use `--project=layout-cover` or `--project=screens-cover` to run one size.
- Registration is closed once an account exists. For another session, import the saved passkey with `addSavedPasskey`, sign in, then `savePasskey` again so the signature counter keeps increasing.
- Known app bugs are listed in `KNOWN_ISSUES.md`; those with tests are marked `test.fail()`. When one starts passing, Playwright reports it; remove `test.fail()` and update `KNOWN_ISSUES.md`.
- `VITE_MUI_LICENSE_KEY` is not overridden, and the tests pass with or without a key.
- Without a license key, Premium logs the "MUI X: Missing license key" message with `console.error` and draws a watermark. `support/test.js` reports that one message as a warning (any other license problem still fails) and hides the watermark with an injected style (it has only inline styles, so it is matched by them), so ARIA snapshots and screenshots do not depend on the key. It also sets `__MUI_X_TELEMETRY_DISABLED__` so the development build does not post to x-telemetry.mui.com.
- With `checkboxSelection` a row's accessible name starts with "Select row" and its first `gridcell` is the checkbox (data cells start at `nth(1)`); in a row being edited `getByRole("checkbox")` also matches boolean cells, so name the one you mean. The `row()` helpers in `interactions.spec.js` and `pages.spec.js` allow the prefix.
- Screenshots are per platform (`-linux.png`) with a 20-pixel tolerance; ARIA snapshots are platform-independent. `support/screenshot.css` hides the app title (it differs between dev and production builds). Review the diffs in the report before running `yarn test:update`; a small icon change is only a few hundred pixels.

### Code Quality

- Run `yarn lint` before committing (both frontend and backend)
- Bump the app version before every push to `dev`, in the last commit of the push: `version` in `eb-frontend/package.json` (the Topbar shows it as `v…`). Use a patch bump for fixes and internal changes, minor for new features, major for big reworks. The backend's `version` is unused; leave it
- Every push to `dev` redeploys the dev site and every push to `master` the prod site: `.github/workflows/deploy.yml` POSTs to that branch's Portainer stack webhook (repo secrets `PORTAINER_WEBHOOK_URL` for dev and `PORTAINER_MASTER_WEBHOOK_URL` for master, both `https://portainer.ourhippocampus.ca/api/stacks/webhooks/<uuid>`; `DEPLOY_TOKEN`, if set, is sent as SWAG's `X-Deploy-Token` header). It runs on the self-hosted runner on TrueNAS (`docker-compose-runner.yml`, labels `self-hosted, truenas`), because the router's banIP allowlist blocks GitHub's own runners; setup and reasons in `docs/deploy-runner.md`. It can also be run by hand from the Actions tab
- No linting warnings allowed
- Use `asyncHandler` wrapper for all async route handlers
- Validate user inputs before database operations
- Centralized error handler in `Middleware/errorHandler.js`
- Frontend errors surfaced via route `errorElement` and snackbar
