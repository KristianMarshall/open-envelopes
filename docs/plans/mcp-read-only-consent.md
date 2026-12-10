# MCP: a read-only choice on the consent page

**Status: planned** (2026-12-10, branch `feature/mcp-read-only-consent`)

## Why

A local agent (Hermes) will build a daily morning brief from the Portfolio
over the MCP server. It should read but not change the budget, and the
server, not the client, must enforce that. The one exception is
`refresh_portfolio_prices`: `get_portfolio` values holdings from saved
prices, which are a day old at 7 AM.

Decided before this plan: read-only is opt-in on the consent page (unticked by
default, so today's connect is unchanged); existing grants are unaffected;
only `refresh_portfolio_prices` gets the exception; no new dependencies,
options or abstractions beyond these two things.

## Screens

**Consent page** (`eb-frontend/src/Pages/Connect/Connect.jsx`). When the
request includes `budget:write`, a `Switch` (MUI `FormControlLabel`) under the
text: **"Read only: this app can't change your budget"**, off by default.
Turned on, the heading and text change to the read-only wording the page
already has for a client that asks for `budget:read` alone ("… wants to read
your budget" / "… but not change anything"), plus one sentence: "It can
still fetch the newest market prices for your Portfolio." Allow sends
`{ readOnly: true }`. A request for `budget:read` alone shows no switch (it is
read-only already), and its text gains the same price sentence.

**Settings > Connected apps** (`Pages/Settings/ConnectedApps.jsx`). The line
already says "Reads and changes the budget." or "Reads the budget." from the
grant's scopes. It stays, with "Reads the budget (read only)." for a grant
whose write scope was turned down, so it is plain which ones were limited on
purpose. The backend works out the scopes from what was granted less what
was refused (below), so this is right without the page knowing how.

No screenshot or ARIA baseline shows either screen (checked: neither
`pages.spec.js` nor `responsive-screens.spec.js` opens them), so nothing is
re-recorded. The e2e test reads the new wording.

## The OAuth change (oidc-provider 9.15)

oidc-provider records a refused scope on the grant itself:
`grant.rejectResourceScope(resource, scope)`. Checked in its source:

- The consent prompt's `rs_scopes_missing` check compares the request with
  `getResourceScopeEncountered()`, which is granted **plus rejected**, so a
  grant that refused `budget:write` doesn't send the browser back to consent
  in a loop.
- The code, access tokens and refresh tokens take their scope from
  `grant.getResourceScopeFiltered()` (`combined_scope.js`,
  `process_response_types.js`, `grants/refresh_token.js`), and
  `getResourceScope()` removes rejected scopes. So every token from the grant
  carries `budget:read` only (plus `offline_access` when asked), at the first
  exchange and at every refresh.

So `POST /api/oauth/interaction/:uid/confirm` (`Assistant/oauthRoutes.js`)
takes a body `{ readOnly }`. When it is `true`, for each resource in
`missingResourceScopes` it adds the asked-for scopes except `budget:write` and
calls `grant.rejectResourceScope(resource, "budget:write")`. Anything else is
as today. The body is checked: `readOnly` absent or a boolean, else 400 (the
check comes before the interaction lookup, so the API test needs no real
interaction). `oauth.js` needs no change: no new option, scope or setting.

`GET /api/oauth/grants` builds each grant's `scopes` from
`resources[mcpUrl]` less `rejected.resources[mcpUrl]` (a small helper beside
`budgetScopes`), and adds `readOnly: true` when `budget:write` is among the
rejected.

## The tool-registry change

One per-tool flag, read only by MCP registration (`Assistant/mcp.js`):
`mcpScope: "budget:read"` on `refresh_portfolio_prices`
(`tools/portfolioChanges.js`). `registerMcpTools` uses
`tool.mcpScope ?? (tool.readOnly ? "budget:read" : "budget:write")` for the
scope challenge. The tool stays `readOnly: false`, so:

- Its MCP annotation stays `readOnlyHint: false` (it does save prices and
  sync linked Net Worth values); a client may still ask its user before
  calling it, which is honest.
- **The in-app assistant's Approve card is unchanged** (it keys on
  `readOnly`). Recommended: the card is about what the chat changes in the
  user's data, and this does change saved prices and Net Worth; the user's
  "allow" setting already skips the card for anyone who doesn't want it.
  Making it skip the card is a separate decision with no need behind it here.

The tool comment in `tools/index.js` gains one line for `mcpScope`.
No other tool changes.

## Security

- **Escalation by the client:** the grant is stored server side and only the
  consent page writes it. A refresh request asking for `scope=budget:write`
  is refused by oidc-provider (`invalid_scope`, "refresh token missing
  requested scope"), and the e2e test checks it. A new authorize request from
  the same client with `budget:read budget:write` finds the grant through the
  provider's session, sees `budget:write` as encountered (rejected) and
  issues read-only tokens without asking again; to give it write access the
  user revokes it in Connected apps and connects again. A new client
  registration gets a new grant and a new consent page.
- **The verifier** (`makeVerifier`) is unchanged: scopes come from the signed
  JWT, and each write tool's `requireScopes("budget:write")` answers 403
  `insufficient_scope`.
- **Refresh tokens:** filtered through the grant at each use, so they stay
  read-only for their 30 days and across rotation.
- **Existing grants:** untouched. They have no `rejected` entry, so they read
  as before, and Connected apps shows them as today.
- **The read-only flag** can only take scopes away; a forged `readOnly`
  (the confirm route already needs the session and the interaction cookie)
  can't add any.
- **The price exception:** a read-only token can make the server fetch from
  Yahoo (forced, about one request per security) on every call. It is the
  user's own agent, the tokens last 10 minutes, and `/mcp` sits behind the
  global rate limit. It never replaces a manual close (`refreshPrices`
  already guarantees that) and refuses dates after tomorrow.

## Tests

- **Unit** (`eb-backend/test/mcp.test.js`): a tool with `mcpScope:
  "budget:read"` and `readOnly: false` is challenged for `budget:read`, keeps
  `readOnlyHint: false`; the registry's `refresh_portfolio_prices` has it and
  no other tool does. A unit test of the grants' scope helper (granted less
  rejected).
- **API** (`specs/api.spec.js`, "MCP server"): confirm with `readOnly: "yes"`
  answers 400; nothing is inserted.
- **MCP flow** (`specs/interactions.spec.js`, `@mcp`): a second test after the
  existing one: a client asks for `budget:read budget:write`, the page shows
  the switch, it is turned on and the wording changes, Allow; the token's
  `scope` is `budget:read` (and `offline_access`); `find_transactions` works,
  `add_vendor` (raw POST with the bearer token) answers 403 with
  `insufficient_scope` in `WWW-Authenticate`; `refresh_portfolio_prices`
  works (the mock answers the same closes an earlier test's forced refresh
  saved, so later `@portfolio` tests see nothing new; checked by running the
  tag); a refresh gives a new token that is still read-only and one asking for
  `budget:write` is refused; Connected apps says "(read only)"; revoke.
- Then lint and unit tests in both packages, and e2e tags `@mcp`,
  `@assistant`, `@portfolio`, `@settings`.
- Screenshots affected: none expected (see Screens).

## Docs

`docs/code/mcp.md` (Scopes, Consent), `docs/features/assistant/portfolio-tools.md`
(the price tool's scope), the user guide's Connected apps paragraph
(`docs/user/guide.md`: the read-only switch), the tool registry comment;
`docs/status.md` and the version bump in the last commit.

## Effort

| Phase | What | Effort |
| ----- | ---- | ------ |
| 1 | Backend: confirm's `readOnly`, grants' scopes, `mcpScope`, unit tests | 2 to 3 hours |
| 2 | Frontend: the switch and wording, Connected apps' "(read only)" | 1 to 2 hours |
| 3 | E2E: the read-only MCP flow, the API check; run the four tags | 2 to 3 hours |
| 4 | Docs, status, version | under an hour |

About a day in all.

## Open questions

1. **The flag's name and place:** `mcpScope: "budget:read"` on the tool
   (recommended: says exactly what it changes and only MCP reads it), or a
   boolean such as `allowedReadOnly: true`.
2. **In-app approval for `refresh_portfolio_prices`:** keep the Approve card
   (recommended, above), or drop it (`approval: false`) since it touches no
   data the user typed.
3. **Upgrading a read-only app:** revoke and connect again (recommended, no
   code), or have the consent page ask again when a read-only client asks for
   write (needs a custom consent check in the provider's policy).
4. **Forced refresh over MCP:** keep `force: true` as in the chat
   (recommended: the agent asks for prices because it wants new ones, and at
   7 AM the last fetch is hours old anyway), or not force it over a read-only
   token, so repeated calls within an hour skip Yahoo.
