# Budget assistant (chat, tools and MCP)

**Status: shipped** (phases 0 to 7 and MCP, 2.12 to 2.18). How it works now: AGENTS.md, "Budget assistant" and "MCP server". Open follow-up: the grid's own chart panel (`chartsIntegration`); see `docs/status.md`.

Plan, 2026-11-14. Phase 0 (the spike) is done: findings in
`docs/features/assistant/spike.md`, folded in below. The read tools of phase 1 are
built on `feature/assistant`. Library names and versions below were
checked on that date; the AI libraries change quickly, so phase 0 confirms
them before anything is built on top.

## Goal

- A chat panel reachable from every page through a button in the top bar, on
  desktop and on phones.
- The assistant can do anything the user can do in the app, through tools.
- The same tools are served over MCP, so a user can connect their own agent
  (Claude Code, Claude Desktop, claude.ai, ...) to their budget instead.
- The LLM side is provider-neutral: Anthropic first, then OpenAI and anything
  OpenAI-compatible (Ollama, Azure, ...).
- Later: the assistant filters, groups and charts the user's data on request.
- As little protocol code of our own as possible: the chat UI, the LLM calls,
  MCP and OAuth all come from the libraries most people use for them.

## The shape

```
              browser                                backend (Express)
  ┌──────────────────────────┐        ┌──────────────────────────────────────┐
  │ top bar button           │        │ POST /api/assistant/chat             │
  │ Assistant panel          │  HTTP  │   AI SDK streamText ── LLM provider  │
  │  MUI X Chat (ChatBox)    │◄──────►│        │ tools                       │
  │  createAiSdkAdapter      │ stream │        ▼                             │
  └──────────────────────────┘        │  Assistant/tools  (one registry)     │
                                      │        ▲            │                │
  ┌──────────────────────────┐  MCP   │        │ tools      ▼                │
  │ the user's own agent     │◄──────►│ /mcp  MCP SDK     db/queries/*       │
  │ (Claude Code, Desktop…)  │ +OAuth │       (bearer token)   (as today)    │
  └──────────────────────────┘        └──────────────────────────────────────┘
```

One registry of tools sits on top of the existing `db/queries` modules. Two
thin adapters expose it: one hands the tools to the in-app agent, one registers
them on the MCP server. Routes, tools and MCP all end in the same query
functions, so validation, SSE events and the rules of the app stay in one
place.

## Libraries

| Job | Library | Why this one |
| --- | --- | --- |
| Chat UI | `@mui/x-chat` (9.0.0-alpha.22, MIT) | What was asked for. Streaming, markdown, tool calls with an approval step, conversation list, themed by our MUI theme. |
| LLM calls, any provider | Vercel AI SDK: `ai` 7 + `@ai-sdk/anthropic`; `@ai-sdk/react` (`useChat`) in the browser | The most used provider-neutral library. Another provider is another small package (`@ai-sdk/openai`, `@ai-sdk/openai-compatible`, `@ai-sdk/azure`, an Ollama provider), not new code. MUI X Chat reads its stream format natively. |
| Tool schemas | `zod` 4 | Both the AI SDK and the MCP SDK take zod schemas, so a tool's input is written once. |
| MCP server | `@modelcontextprotocol/server` 2 + `/express` + `/node` | The official SDK. It serves Streamable HTTP, validates tool input and checks bearer tokens; we write no protocol code. |
| OAuth authorization server | `oidc-provider` 9 | The certified Node library. It has what the MCP spec asks for: PKCE, resource indicators, Client ID Metadata Documents and dynamic registration. |

### The stream format decides most of it

The backend route is the AI SDK's `streamText` with our tools, piped to the
response as the AI SDK's "UI message stream". Writing our own adapter over a
provider's SDK would mean translating every provider's events ourselves, once
per provider.

In the browser, the spike found that MUI X Chat (alpha.22) can show an
approval request but can't send the answer back or start the follow-up reply:
its `createAiSdkAdapter` has no `addToolApprovalResponse`, and it drops the
approval's signature. So `useChat` from `@ai-sdk/react` owns the
conversation (sending, streaming, approvals with their signature, the
automatic follow-up after an approval, stop) and `ChatBox` only renders it,
through its controlled `messages` prop. The glue is about 100 lines:
`AssistantPanel.jsx` (an adapter whose `sendMessage` calls
`chat.sendMessage` and returns an empty stream, and whose
`addToolApprovalResponse` calls `chat.addToolApprovalResponse`) and
`toMuiMessages.js`, a pure function converting the AI SDK's message parts to
MUI's (unit tested). Checked in the spike: live streaming, Approve and Deny,
stop, errors, and a forged approval refused.

### Why not the Anthropic SDK directly

`@anthropic-ai/sdk` is the best fit if Anthropic were the only provider ever:
new API features arrive there first, and its tool runner does the loop. But
the goal names other providers, and with it we would own a provider interface,
the stream translation above and a second implementation for OpenAI.
`@ai-sdk/anthropic` calls Anthropic's own Messages API (it is not an OpenAI
compatibility layer) and passes Anthropic-only settings through
`providerOptions` (thinking, effort, prompt caching). The cost is that a
brand-new Anthropic feature can take a while to appear there. Decided: the AI
SDK.

### Things to know about the libraries

- **MUI X Chat is an alpha.** Its API can change between releases. Keep it in
  one folder (`src/Assistant/`), import it through a new `#mui-x/chat` module
  like the other MUI X packages, and pin the exact version.
- It depends on `@mui/x-internals` 9.18.0, and all MUI X packages must share
  one copy (see "DataGrid" in `AGENTS.md`). So adopting it means bumping the
  grid, pickers and charts from 9.17 to 9.18 first, as its own commit with a
  full test run.
- API names as built (the spike checked them): approval is
  `streamText({ toolApproval: { name: "user-approval" } })`, signed with
  `experimental_toolApprovalSecret` (a new `.env` value,
  `ASSISTANT_APPROVAL_SECRET`); the step limit is `stopWhen: isStepCount(n)`;
  the response is `pipeUIMessageStreamToResponse({ response, stream:
  toUIMessageStream({ stream: result.stream, tools, originalMessages }) })`;
  `convertToModelMessages` is async.
- MUI's Material `ChatBox` (alpha.22) has no stop button: we add one in a
  composer slot. Errors in the automatic follow-up after an approval reach
  `chat.error`, not MUI, so the panel shows that itself. MUI keeps its own
  unused copy of the messages; retry, regenerate and saved conversations go
  through `useChat`.
- `ai` 7 and `oidc-provider` 9 are ESM-only; the backend is CommonJS.
  Checked 2026-11-14: every package in this plan loads with a plain
  `require()` (Node's `require(esm)`, on by default since 22.12), so the
  backend stays CommonJS. `oidc-provider`'s class is
  `require("oidc-provider").default`. `ai` 7 needs Node 22 or newer (we
  use 24).
- Converting the backend to ESM is not part of this plan. It would touch
  all 41 files that use `require`, the `__dirname` reads in `db/db.js`, and
  the e2e clock preload (`tests/support/fixed-clock.cjs`): that patches the
  CommonJS build of Luxon, and ESM `import` loads Luxon's separate ESM
  build, so the pinned test date would silently stop applying. If it is ever
  wanted, it is its own change with its own full test run.
- The MCP SDK's own authorization-server helpers are frozen in a legacy
  package; its docs say to use a dedicated identity provider. That is why a
  separate library is needed for that half.

## The tool registry

`eb-backend/Assistant/tools/`, one file per resource, mirroring `Routes/`:

```js
// Assistant/tools/vendors.js
module.exports = [
  {
    name: "list_vendors",
    description: "All vendors, with their default envelope.",
    input: z.object({}),
    readOnly: true,
    run: () => vendorTable.getVendors(),
  },
  {
    name: "create_vendor",
    description: "Add a vendor.",
    input: z.object({ vendorName: z.string(), categoryID: z.number().optional() }),
    run: (args, ctx) =>
      vendorTable.createVendor(vendorTable.vendorFromBody(args, true), ctx.sourceID),
  },
];
```

- A tool is plain data plus one function. `run` calls the same
  `<thing>FromBody` and query function as the route, so a tool can't do what
  the API refuses, and its writes send SSE events like any other.
- `readOnly` drives two things: whether the chat asks before running it, and
  the MCP `readOnlyHint` annotation.
- `Assistant/tools/index.js` collects the files. `toAiSdkTools(tools, ctx)`
  and `registerMcpTools(server, tools, ctx)` are the two adapters, a few
  lines each.
- Where a route does work inline today, that work moves into the query module
  so the route and the tool share it.
- Reads need more than the routes offer. The model can't take in every
  transaction, so list tools take filters (date range, account, envelope,
  vendor, text) and a row limit, and there are summary tools (spending by
  envelope or vendor over a period, balances, the month's budget). These are
  new query functions, written when their tool is.
- Rough size: 25 to 30 tools covering transactions, envelope transfers, Got
  Paid, envelopes and groups, accounts, vendors, net worth, and the reports.
- An error from a tool goes back to the model as the tool's result (the
  `ApiError` message), so it can correct itself.

Not planned: a tool that runs raw SQL. It would bypass every rule above.

## The chat route

`POST /api/assistant/chat`, behind the normal session gate:

- Takes the conversation's messages, runs `streamText` with the system prompt,
  the tools and a step limit, and pipes the UI message stream back.
- The system prompt explains the app's vocabulary (envelopes, Available to
  Budget, Got Paid, debts are negative) and gives today's local date, which
  the browser sends as the Got Paid button does.
- Settings come from the backend's `.env`: `ASSISTANT_PROVIDER`
  (`anthropic`), `ASSISTANT_MODEL`, and the provider's key
  (`ANTHROPIC_API_KEY`). The key never reaches the browser. With no key the
  feature is off: `GET /api/assistant` says so and the top bar shows no
  button.
- Default model: `claude-sonnet-5-5`, with adaptive thinking. In the MVP it
  is one env value; phase 4 moves the choice into the app.
- Limits: a step cap per message, a `max_tokens` cap, its own rate limit, and
  the stop button aborts the request.
- A model can decline a request (`stop_reason: "refusal"`); the route reports
  that as a normal chat error.
- Writes ask first by default (a setting can turn that off, see "Decided").
  A tool that isn't `readOnly` produces a `tool-approval-request`; the chat
  shows what it wants to do with Approve and Deny, and it runs only after
  Approve. Approvals are signed, so a client can't approve a call the server
  didn't ask about.

For tests the provider is `mock` (`MockLanguageModelV4` from `ai/test`,
`Assistant/mockModel.js`, scripted on the last message), so the e2e suite
never calls a real LLM. Tests must not assert on its tool call IDs.

## The panel

- A button in the top bar, next to Undo and Redo.
- Desktop and the inner screen: a drawer on the right, beside the page, so the
  user watches the page change while talking. Phones (below 600px, the list
  view breakpoint): a full-screen dialog, like the row edit dialog.
- `src/Assistant/`: the panel, the adapter and the tool renderers. The chunk
  is loaded lazily on first open, so it adds nothing to the initial load.
- The MVP keeps the conversation in memory: it survives moving between pages
  and is gone after a reload. Saved conversations are phase 5.
- Changes the assistant makes reach the open page the way another tab's
  changes do: SSE events update the grids and the loaders revalidate.

## MCP server

- `ALL /mcp` on the same backend, mounted before the `/api` session gate. It
  takes a bearer token only, never the session cookie, so another site can't
  ride on a signed-in browser.
- Stateless Streamable HTTP: `createMcpHandler` builds a server per request
  and registers the tools from the registry.
- Protocol version 2026-07-28.
- Built (phase 3): see AGENTS.md, "MCP server". Switch it on with
  `MCP_ENABLED=1` and `PUBLIC_URL=https://<host>`. `today` for tools is the
  server's local date.
- The frontend's nginx (`nginx.conf`) passes `/mcp` (unbuffered), `/oauth/`
  and `/.well-known/oauth-*` to the backend. SWAG needs the same locations in
  the site's proxy conf: `/mcp` with `proxy_buffering off`, `/oauth/` and
  `/.well-known/oauth-` as plain proxies, all with the real `Host` and
  `X-Forwarded-Proto` (the backend trusts one proxy hop) and, if you gate by
  path, allowed without the SWAG login (the agent has no browser session).

### Authorization

The MCP spec makes the server an OAuth 2.1 resource server. It publishes
RFC 9728 metadata, answers 401 with a pointer to it, and accepts only tokens
issued for it (the audience check). The MCP SDK does all of that:
`requireBearerAuth`, `mcpAuthMetadataRouter`, and `expectedResource`. We
supply one function that verifies a token.

Something must issue the tokens. The plan is `oidc-provider` inside the
backend:

- The user adds the server's URL to their agent; the agent opens a browser to
  our authorize page.
- That page uses the session the app already has: sign in with the passkey if
  needed, then a consent screen ("Claude Desktop wants to read and change
  your budget").
- Clients identify themselves with a Client ID Metadata Document, the spec's
  first choice. Dynamic registration is deprecated in the spec but still what
  some clients use, so it stays on as a fallback, rate limited.
- PKCE and resource indicators are on. Tokens are short-lived with refresh
  tokens. Scopes: `budget:read` and `budget:write`; a read-only token only
  gets the `readOnly` tools.
- `oidc-provider` stores clients, grants and tokens through an adapter. Ours
  is one small MySQL table (a migration).
- Settings gets a "Connected apps" list to revoke access.

Our own code here is the token-verify function, the storage adapter, the
consent page and the revoke list. The protocol itself is the two libraries.

The OAuth spike (`docs/features/assistant/oauth-spike.md`) ran this end to end
with the MCP SDK's own client, in both client ID metadata and dynamic
registration modes: 401 challenge, discovery, PKCE, consent through the
session, an ES256 JWT for the `/mcp` audience, refresh, and the read tools.
Wrong-audience, tampered and cookie-only requests are refused. What it adds
to the plan:

- **Mount order:** `/mcp` and `/.well-known/*` before the session middleware;
  `/oauth/*` and `/interaction/*` after it.
- **Signing key:** our own ES256 key, persisted (`.env` or a file), so tokens
  survive a restart and the MCP verifier checks them locally.
- **Consent page:** an SPA page calling JSON endpoints, not a server-rendered
  form. Helmet's `form-action 'self'` would block a form's redirect to the
  client, and the backend parses JSON only. Signed out, it goes to the app's
  sign-in with a return address first.
- **Write scope:** the 401 challenge names no scope, so the client asks for
  the protected resource metadata's `scopes_supported` (`budget:read
  budget:write`) and one consent covers both. Each tool checks its own scope
  (`scopeChallenge`: `requireScopes("budget:read")` or `"budget:write"`).
  The first version asked for `budget:read` only and relied on step-up after
  a 403, but Claude's clients (tried November 2026) don't step up: they tell
  the user to reconnect. Whether a change needs the user's OK is then the
  client's own per-tool permission (Claude asks for write tools by default).
  A client that asks for `budget:read` itself still gets a read-only token.
- **Revoking** a connected app ends its refresh token at once; its current
  access token lives until it expires (10 minutes).
- **Proxy:** SWAG and nginx pass `/mcp`, `/oauth/`, `/interaction/` and
  `/.well-known/*` to the backend with the real `Host` (the SDK's host check
  refuses others) and no buffering on `/mcp`; `PUBLIC_URL` sets the issuer.
- **Storage:** one `oauthStore` table for every `oidc-provider` model (about
  80 lines plus a migration); not run in the spike.
- Pin `@modelcontextprotocol/express` >= 2.0.2 (2.0.1 ignored
  `expectedResource`).

## Phases

Work happens on a `feature/assistant` branch. Each phase is merged to `dev`
when it is done and tested; with no API key set nothing is visible, so
merging early is safe.

**Phase 0: spike (done, not merged; branch kept as a reference).** Proved
the stack:

- bump MUI X to 9.18 and run the full suite;
- render `ChatBox` in a drawer with MUI's echo adapter;
- `require()` the AI SDK from the backend and stream one real answer with one
  read tool into the chat;
- run one approval round trip (a tool that asks, Approve, then the result):
  phase 2 depends on MUI X Chat and AI SDK 7 agreeing on those chunks;
- write down what differs from this plan.

**Phase 1: MVP, a read-only assistant.**

- The registry with the read and summary tools.
- The chat route with Anthropic.
- The panel on desktop and phones.
- Result: "how much did I spend on groceries last month?", "which envelopes
  are over budget?".

**Phase 2: changes, with approval.**

- The write tools, each behind Approve / Deny.
- The page updates through SSE.
- Result: "add a $40 transaction at Costco from Groceries", "move $50 from
  Dining to Gas".

**Phase 3: MCP.**

- The `/mcp` endpoint over the same registry.
- `oidc-provider`, the consent page, the revoke list, the proxy rules.
- Its spike is done (see "Authorization"). Still to check by hand: a passkey
  sign-in through the consent page in a real browser, and Claude Code or
  Claude Desktop connecting.
- Result: Claude Code or Claude Desktop connects to the budget.

**Phase 4: providers and models chosen in the app (built).**

- A Settings section lists the providers: Anthropic, OpenAI and
  OpenAI-compatible (a base URL, which covers Ollama and Azure), each with
  its key and the models to offer. They are saved in the database; a key is
  write-only (the API never sends it back, only whether one is set). The
  `.env` values stay as the starting configuration.
- Azure OpenAI v1 endpoints use the AI SDK's native Responses API provider.
  Other OpenAI-compatible services, such as Ollama, continue using Chat
  Completions. Azure routing is selected by the endpoint hostname.
- OpenAI-compatible models can set a per-model reasoning effort in Settings.
  Leaving it on "Provider default" sends no override; available levels depend
  on the model and provider.
- Keys are encrypted at rest: AES-256-GCM from Node's built-in `crypto`, a
  random IV per key, with the master key in the backend's `.env`
  (`ASSISTANT_SECRET_KEY`, separate from `SESSION_SECRET`) and never in the
  database. A database dump or backup then holds no usable key. Losing the
  master key means entering the provider keys again. Settings shows only a
  key's last four characters.
- A model picker in the panel's composer, like the one in VS Code's Copilot
  chat: models grouped by provider, switchable at any point in a
  conversation. MUI X Chat has a model selector example to start from. The
  choice is remembered per browser.
- The chat request names the model; the backend only accepts one that is
  configured.

*Built as planned. Details: the provider's own models are edited in the same
dialog, the `.env` model is a read-only entry ("From server settings"), and
the model picker is the composer toolbar slot. See AGENTS.md ("Budget
assistant").*

**Phase 4b: token counts and cost estimates (built).**

- The AI SDK reports the tokens of every response (input, output, cached).
  The panel shows them per message and per conversation.
- Cost is tokens times a price per model. Prices are entered with the model
  in Settings (prefilled for the known models), since no provider API
  returns them; a model without a price shows tokens only.

**Phase 5: saved conversations (built).**

A browser refresh or switching device lost the chat. Conversations are
saved on the server instead:

- An `assistantConversation` table (user, title, created, updated, the
  messages as the AI SDK's UI messages in JSON; keyed on user and the
  conversation ID the chat sends). The chat route saves the conversation
  when a reply finishes (`toUIMessageStream`'s `onEnd` gives the full message
  list), so nothing is lost if the tab closes mid-reply.
- Built with a plain Material popover list (`ConversationMenu.jsx`), not MUI
  X Chat's conversation list: that one is a side pane with no rename or
  delete, and too wide for the drawer.
- The title is the first question, trimmed; a model-written title can come
  later if that reads poorly.
- `GET /api/assistant/conversations` (title and date, newest first),
  `GET .../:id` (the messages), `DELETE .../:id`, and a rename.
- The panel: a conversation list (MUI X Chat has one, with history loading;
  the panel's header menu or a side list on wide screens), "New chat" starts
  one, and the open conversation's ID is remembered per browser, so a reload
  reopens it. `useChat` gets the saved messages as its starting messages.
- Old conversations are kept until deleted; a setting to delete ones older
  than N months can come later.

**Phase 5b: memory (built).**

The assistant should know how this user budgets, why past decisions were
made, and what earlier chats covered, without the user repeating it.

- **What it stores:** short notes, each with a kind, the text, and when and
  in which conversation it was written:
  - `preference`: how the user budgets and wants help ("pays the credit card
    in full each month", "cover overspending from Dining Out first", "keep
    answers short").
  - `decision`: a change and its reason ("raised Groceries to $500 in Nov
    2026 because prices went up").
  - `goal`: a target and date ("$3,000 in Vacation by June 2027").
  - `fact`: lasting facts about the money ("paid every second Friday", "car
    insurance is due each March", "Costco is groceries unless the memo says
    gas").
- **How it uses them:** every chat's system prompt gets the user's notes
  (they are short; when they grow past a limit, only the newest and the
  goals and preferences, with a `search_memory` tool for the rest). Tools:
  `remember` (new note), `update_memory`, `forget`, and `search_memory`
  (also searches saved conversations' titles and summaries, for "what did
  we talk about last month?").
- **Conversation summaries:** when a conversation is saved, the model writes
  a few lines on what was discussed and decided (one cheap call, the
  smallest configured model), stored with the conversation and used by
  `search_memory`.
- **No approval for notes, but always visible:** the chat shows
  "Remembered: …" as a collapsed tool call, and Settings > Assistant gets a
  "Memory" list to read, edit and delete notes, and a switch to turn memory
  off. Writing a note changes no budget data, so it doesn't wait for
  Approve.
- **What it must not store:** account or card numbers, passwords, anything
  the user asks it to forget, and guesses. The prompt says so, and notes
  are capped in length.
- **MCP:** the memory tools are in the registry, so an outside agent shares
  the same notes (read with `budget:read`, write with `budget:write`).
- **Privacy:** notes go to the model provider with every chat, like the
  budget data. The Settings switch turns memory off entirely.

Ideas for what else the assistant could remember or offer, to be picked
from once memory exists:

- A monthly check-in it can start: what changed since last month, envelopes
  that keep running short, goals on or off track.
- Irregular yearly costs it has seen in the transactions (insurance, gifts,
  subscriptions), offered as notes with a suggested monthly amount.
- Which vendor goes with which envelope, learned from how the user files
  transactions, used when it adds one.
- Patterns the user has accepted or turned down ("don't suggest cutting
  Coffee again"), so it doesn't repeat advice.

**Phase 6: undo for the assistant's changes (built).**

- A write tool's result carries the rows before and after (`recorded()` in
  `tools/recorded.js`); the panel pushes them onto the global undo history as
  ordinary steps (`useAssistantUndo`, `assistantUndoStep.js`).
- The tab's own SSE events don't drop those steps: the chat's writes use the
  source `assistant:<tab ID>` and `MainLayout` skips `dropStale` for it.
- Not undoable (no resource can): accounts and added envelope groups.

**Phase 7: views and charts on request (built).**

- Tools that run in the browser instead of the backend: open a page, and set
  a grid's filters, sorting, grouping, aggregation and pivoting.
- Data Grid Premium's AI Assistant already defines the shape of such a
  request (`PromptResponse`: filters, sorting, grouping, aggregation,
  pivoting, row selection, chart) and applies it to a grid. The tool reuses
  it instead of inventing one.
- Charts: the grid's charts integration (`chartsIntegration`,
  `GridChartsRendererProxy`, `ChartsRenderer` from Charts Premium) draws a
  chart from the grid's current view. A second option is a chart drawn inside
  the chat from a tool's data, as a custom tool renderer.

*Built: details in AGENTS.md, "Budget assistant". `PromptResponse`'s apply
function isn't exported, but `apiRef.aiAssistant.processPrompt()` applies a
response that the grid's `onPrompt` returns, so the tool hands over a
ready-made one. Only the chart drawn in the chat was built; the grid's
`chartsIntegration` needs a chart panel on each page and is a follow-up.*

### Rough effort

Developer-days, to be corrected after phase 0:

| Phase | Days |
| --- | --- |
| 0 Spike | done |
| 1 Read-only assistant (MVP) | 3-4 |
| 2 Changes with approval | 2-3 |
| 3 MCP and OAuth | 4-6 |
| 4 Providers and model picker | 2-3 |
| 4b Tokens and cost | 1 |
| 5 Saved conversations | 2 |
| 5b Memory | 2-3 |
| 6 Undo | 1-2 |
| 7 Views and charts | 4-6 |

Most of phase 1 is the read tools: which questions they can answer decides
how useful the assistant is.

### Why this order

- The registry comes first because both the chat and MCP stand on it.
- Chat before MCP: the chat needs no new sign-in (it uses the session), so
  the MVP is small. MCP's size is almost all OAuth.
- Read-only before writes: the first merge can't change anyone's data, and
  the tool descriptions and system prompt get tuned on safe questions.
- If connecting an outside agent matters more than the in-app chat, phases 1
  and 3 can swap: the registry and MCP first, the chat after.

## Testing

- **Registry:** an API test calls every read tool through a test-only route
  or the MCP endpoint and checks its shape. Write tools are exercised in
  `interactions`, since API tests must not insert rows.
- **Chat:** page tests with the `mock` provider, scripted to call a tool,
  ask for approval and answer.
- **MCP:** the SDK's in-memory client for the tool list and calls; API tests
  for the 401 challenge, the metadata documents and a token for the wrong
  audience.
- **Layout:** the panel joins the `screens-*` baselines (drawer on desktop,
  dialog on the cover screen).

## Risks

- **Alpha chat library.** Mitigated by isolating it and pinning the version;
  an upgrade is its own task.
- **Cost.** Every message sends the tool list and the history. Prompt caching
  on the system prompt and tools, the step cap and the list tools' row limits
  keep it down.
- **Privacy.** Budget data is sent to the provider for every question. The
  feature is off without a key, and phase 4's Ollama support keeps it on the
  user's own hardware.
- **Wrong changes.** Every write needs Approve in the chat. Over MCP the
  user's own agent decides; the tools carry the read-only and destructive
  hints, and the scope can be read-only.
- **A public OAuth server.** `/mcp` and the OAuth endpoints are reachable
  from the internet. They get the rate limiter, and the feature has its own
  switch (`MCP_ENABLED`), off by default.

## Decided (2026-11-14)

0. **`useChat` owns the chat, MUI X Chat renders it** (after the spike; the
   fallback was making Approve a plain "approved" message).

1. **The AI SDK**, not the Anthropic SDK directly.
2. **`oidc-provider` in the backend** issues the MCP tokens.
3. **Default model `claude-sonnet-5-5`.** Providers and models are to be
   configurable in the app with a quick picker (phase 4); token counts and
   cost estimates are wanted too, after the MVP (phase 4b).

4. **Approval is a setting**, from "ask before every change" (the default,
   and all the first version has) to "allow everything". The setting comes
   with phase 2's write tools; levels in between can be added if wanted.

## Sources

- MUI X Chat: adapters, the AI SDK adapter, tool calling and tool approval
  (`mui.com/x/react-chat/`)
- Data Grid: AI Assistant and Charts integration (`mui.com/x/react-data-grid/`)
- MCP TypeScript SDK docs: `docs/serving/express.md`,
  `docs/serving/authorization.md`, `docs/get-started/packages.md`
  (github.com/modelcontextprotocol/typescript-sdk)
- MCP authorization spec (modelcontextprotocol.io/specification, basic/authorization)
- AI SDK: chatbot tool usage (ai-sdk.dev)
- `oidc-provider` configuration reference (github.com/panva/node-oidc-provider)
