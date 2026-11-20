# Spike: MCP endpoint + OAuth authorization server

**Status: reference.** The OAuth and MCP spike; built as `eb-backend/Assistant/oauth.js` and `mcp.js`.

Throwaway spike for `docs/features/assistant/plan.md` ("MCP server", "Authorization").
Not for merge. Code: `eb-backend/Assistant/{mcp,oauth,mount}.js` (about 280
lines), a few lines in `eb-backend/index.js`, and `spike-client/` (a real MCP
OAuth client, a cookie helper and curl checks, about 250 lines).

Versions: `@modelcontextprotocol/server` 2.4.0, `/express` 2.0.2, `/node`
2.1.2, `/client` 2.4.0, `oidc-provider` 9.15.0, `jose` 6.2.17, Node 22.21.1.

## Verdict

The design works end to end, with no workarounds in the production path. A
real client (`@modelcontextprotocol/client`) ran: 401 challenge, RFC 9728
discovery, registration (both CIMD and DCR), authorize with PKCE and
`resource`, consent through the app's session, token, refresh, then
`tools/list` (10 read tools, `readOnlyHint`) and `find_transactions`.

## What was proven

1. **MCP endpoint.** `ALL /mcp`, stateless (`createMcpHandler` per request,
   one `McpServer` per request with the tools where `readOnly`; zod `input`
   goes straight into `inputSchema`). The packages are ESM-only; the CommonJS
   backend loads them with `require()` (Node 22.12+ `require(esm)`, no flag,
   no change to the backend's module type). Node 24 in the images is fine.
2. **Token check.** `requireBearerAuth({ verifier, requiredScopes:
   ["budget:read"], resourceMetadataUrl, expectedResource })` and
   `mcpAuthMetadataRouter`. `@modelcontextprotocol/express` 2.0.2 (what
   `yarn add` picks today) does pass `expectedResource` on; the 2.0.1 warning
   is moot as long as the version stays >= 2.0.2 (pin it, and keep the wrong
   audience test below). Results with curl:
   - no token: `401`, `WWW-Authenticate: Bearer error="invalid_token",
     error_description="Missing Authorization header", scope="budget:read",
     resource_metadata="http://localhost:13193/.well-known/oauth-protected-resource/mcp"`
   - valid token 200; garbage token 401; tampered signature 401; session
     cookie only 401 (so a signed-in browser can't be ridden on)
   - token whose `aud` is another resource: 401 "Token was not issued for this
     resource" (this is `expectedResource` working)
   - wrong `Host` header: 403 from `hostHeaderValidation`
3. **Authorization server: oidc-provider 9**, mounted with
   `router.use("/oauth", provider.callback())` and `provider.proxy = true`.
   Issuer is `PUBLIC_URL + "/oauth"`. Config used (all in `oauth.js`):
   - `pkce.required: () => true`, public clients only
   - `scopes: openid offline_access budget:read budget:write`
   - `issueRefreshToken: (ctx, client) => client.grantTypeAllowed("refresh_token")`
     (the default needs `offline_access`; the SDK client adds it itself, but
     this makes it not depend on that). Refresh tokens rotate by default: the
     old one is refused after use (tested).
   - `features.resourceIndicators` with `getResourceServerInfo` returning
     `{ scope, audience: mcpUrl, accessTokenFormat: "jwt", accessTokenTTL: 600,
     jwt: { sign: { alg: "ES256" } } }`, throws `errors.InvalidTarget` for any
     other resource (the client gets `error=invalid_target` on the redirect),
     `defaultResource` = the MCP URL
   - `features.clientIdMetadataDocument: { enabled: true, ack: "draft-03" }`
     (experimental; the `ack` is required) and `features.registration`
   - `features.devInteractions` off; `interactions.url` -> `/interaction/:uid`
   - `jwks`: our own ES256 key made with `jose` at start, so the MCP verifier
     checks tokens locally with the public half (`createLocalJWKSet`)
   - `clientDefaults.id_token_signed_response_alg: "ES256"`: **needed**, since
     the library's default RS256 is refused when the only key is ES256 (DCR
     failed with `id_token_signed_response_alg must be 'ES256'`)
   - Access token claims: `iss`, `aud` = `/mcp` URL, `sub` = our `userID`,
     `scope`, `client_id`, `jti`, `exp` (10 minutes).
4. **Sign-in and consent through the session.** `GET /interaction/:uid`: with
   `req.user` set, a `login` prompt is finished at once with
   `accountId = String(req.user.userID)`, then the `consent` prompt shows a
   minimal page (client name, scopes, Approve and Deny posts). Approve builds
   a `Grant` (`addOIDCScope`, `addResourceScope` from
   `prompt.details.missing*`) and calls `interactionFinished`. This works
   because the interaction routes are in the same Express app, after
   `passport.authenticate("session")`; the browser sends the app's cookie.
   Without a session the spike answers 401 text.
   **Real redirect:** `res.redirect("/login?returnTo=" + encodeURIComponent(req.originalUrl))`
   and the SPA's sign-in page, after a successful passkey login, goes back to
   `returnTo` when it is a same-origin path starting `/interaction/`. The
   interaction's own `_interaction` cookie (path `/interaction/:uid`, 10 min
   TTL) survives the detour. Needs a small frontend change (a `returnTo` the
   sign-in page honours; today signing in revalidates in place). The
   interaction page and the sign-in page must be on the same origin as the app.
5. **Real client.** Script `spike-client/run.mjs`; the "browser" is `fetch`
   with `redirect: "manual"` carrying a session cookie (made by
   `mkcookie.cjs`, which inserts a `sessions` row for user 1 and signs the id,
   standing in for a passkey sign-in) plus the provider's cookies. Both modes
   worked: `MODE=dcr` and `MODE=cimd` (the client's `clientMetadataUrl`; the SDK
   uses it when the server metadata says `client_id_metadata_document_supported`).
   Token scope came out `budget:read`; a read-only token lists and calls the
   read tools. `refresh_token` grant works.

## Findings that change or sharpen the plan

- **The client asks for the scope in the 401 challenge, not for everything.**
  The challenge says `scope="budget:read"` (from `requiredScopes`), so the SDK
  requests only that (plus `offline_access`). Write tools must use the SDK's
  step-up: register them with `scopeChallenge: requireScopes("budget:write")`;
  the server answers 403 `insufficient_scope` and the client re-runs
  authorization with the larger scope. Not tested here (the spike has no write
  tools); the consent page then shows the extra scope. Alternative: put both
  scopes in the PRM `scopes_supported` and the gate's `requiredScopes`, but then
  every client gets write access. Step-up is the better match for the plan.
- **A CIMD document must list every scope the client asks for**, `offline_access`
  included, or authorize fails with `invalid_scope` ("requested scope is not
  allowed"). Clients that publish a document are responsible; DCR clients get
  the `clientDefaults.scope`.
- **oidc-provider's CIMD fetch refuses loopback, private and special-use
  addresses** (an SSRF guard on the connected socket), so CIMD can't be tested
  against a local server. The spike drops the guard with the `fetch` option
  when `SPIKE_ALLOW_LOCAL_FETCH` is set, serving the client document over
  https on localhost with a self-signed cert (`NODE_EXTRA_CA_CERTS` for the
  backend). That is the only test aid; the guard stays in real use. Also: the
  `client_id` must be an https URL with a path; the redirect URI could be
  `http://localhost:8090/callback` (loopback http is allowed for native
  clients). `allowFetch` / `allowClient` hooks are where a host allowlist would
  go if we want one. Documents are cached 30 s to 24 h by their cache headers.
- **Helmet's CSP `form-action 'self'` breaks the consent post in real
  browsers.** The approve form posts, gets a 303 chain that ends at the client's
  redirect URI (`https://claude.ai/...`, `http://localhost:port/...`), and
  Chrome applies `form-action` to redirects of a form submission. curl and
  `fetch` don't care, so the spike didn't hit it. Fix when building: a
  per-route CSP on `/interaction` (`form-action` allowing the client's redirect
  origin, or the consent page posts with `fetch` and navigates itself), or
  render the consent page in the SPA and call a JSON endpoint. The SPA route is
  probably the nicest (MUI, same styling, no CSP exception) and the backend
  keeps JSON only; the SPA calls `GET /api/oauth/interaction/:uid` and
  `POST .../confirm`, which call `interactionDetails` / `interactionFinished`
  (they need the `_interaction` cookie, which is sent to the same origin).
  Decide at build time; only this finding is certain.
- **The app parses JSON only, on purpose.** The consent forms in the spike use
  `express.urlencoded` scoped to the interaction router. The unguessable uid
  plus `sameSite: lax` (no cookie on a cross-site POST) stand in for a CSRF
  token, but the SPA/JSON route above avoids the question altogether.
  oidc-provider reads its own urlencoded bodies (the token endpoint) itself and
  uses `req.body` when `express.json()` already parsed JSON (DCR), with a
  warning in the log ("already parsed request body"), which is harmless.
- **JWT access tokens aren't stored, so revoking a grant doesn't kill an
  already-issued access token**: it stops working at its `exp` (10 min).
  Revocation = revoke the Grant (its refresh tokens die at once). If an instant
  kill is wanted, the verifier can check the token's `jti`/grant against a
  deny list or the Grant in the adapter on each call (one query); I'd skip it.
- **The signing key must persist** (env var or file, a JWK), and rotating it
  needs the old public key kept in the verifier's set until tokens expire.
  Generated per start in the spike, so a restart invalidated all tokens.
- **Metadata URLs.** The SDK's `mcpAuthMetadataRouter` serves
  `/.well-known/oauth-protected-resource/mcp` and
  `/.well-known/oauth-authorization-server` (a mirror of our hand-written
  RFC 8414 object, about 15 lines, `oauth-metadata` in `mount.js`). oidc-provider
  itself serves `/oauth/.well-known/openid-configuration` and
  `/oauth/.well-known/oauth-authorization-server`; the path-aware form for an
  issuer with a path, `/.well-known/oauth-authorization-server/oauth`, is a 404
  and the SDK client fell back to the append form fine. Other clients (Claude,
  Cursor) may probe differently; cheap insurance is a one-line route that serves
  the provider's discovery there too, or using an issuer without a path
  (needs the provider at the root, which clashes with `/auth`, `/token`, `/reg`;
  I'd keep `/oauth`).
- Interaction cookies: oidc-provider sets `_interaction`, `_interaction_resume`
  (and `_session` after login) with `httpOnly`, `sameSite` from its config
  (default `none`/`lax` logic) and `secure` from the request when
  `provider.proxy = true`. The app's own cookie is `lax` and was sent on the
  top-level navigation to `/interaction/:uid`, which is what makes the session
  re-use work. It would not work in an iframe or a POST from another site.
- oidc-provider keeps its own provider session (`_session`) in addition to the
  app session; consent is remembered per Grant. Each authorize with
  `prompt=consent` (the SDK adds it with `offline_access`) shows the consent
  page again, which is what we want for agents.

## Pieces we would own (rough sizes)

| Piece | Where | Size |
|---|---|---|
| `verifyAccessToken` (jose + audience + scopes -> `AuthInfo`) | `Assistant/mcp.js` | about 25 lines (done) |
| MCP mount, tool registration from the registry | `Assistant/mcp.js` | about 50 lines (done) |
| oidc-provider config (above) | `Assistant/oauth.js` | about 70 lines (done) |
| Signing key load/persist | env or file | about 15 lines |
| Storage adapter (MySQL) | `Assistant/oauthAdapter.js` + migration | about 80 lines |
| Interaction (login redirect, consent, abort) | routes + SPA page | about 60 backend + one SPA page (about 120) |
| `returnTo` after sign-in | frontend login | about 15 lines |
| Connected apps list + revoke | route + Settings tab | about 50 backend + 100 frontend |
| Write-tool `scopeChallenge` | tools registration | few lines |
| Tests | `api.spec.js`, unit | the verifier unit test; the flow test below |

MySQL adapter: the interface is `upsert(id, payload, expiresIn)`, `find(id)`,
`findByUid(uid)`, `findByUserCode(code)`, `consume(id)`, `destroy(id)`,
`revokeByGrantId(grantId)`, constructed with the model name. One table is
enough: `oauthStore (model VARCHAR, id VARCHAR PK(model,id), payload JSON,
grantId, uid, userCode, expiresAt, consumedAt)` with indexes on `grantId`,
`uid` and `expiresAt` (a periodic delete of expired rows, like the sessions
store does). Models stored: `Session`, `Interaction`, `Grant`,
`AuthorizationCode`, `RefreshToken`, `Client` (DCR clients), `ReplayDetection`
(not needed here), `RegistrationAccessToken`. JWT access tokens are not
stored. The "Connected apps" list is the `Grant` rows for the user
(`payload.accountId`, `clientId`, `openid.scope`, `resources`, `iat`) joined
with the `Client` rows or the CIMD client's name; revoke = `provider.Grant.find(id)`
then `grant.destroy()` (or `revokeByGrantId`), which also deletes its refresh
tokens. The package's `lib/adapters/memory_adapter.js` shows the interface;
the library repo's example adapters (not checked) are templates. The adapter
details in this paragraph come from the library's interface, not from running
a MySQL adapter in the spike.

## HTTPS / SWAG / proxy notes

- Set `PUBLIC_URL=https://<host>`; issuer, the MCP resource URL (the `aud`) and
  all metadata derive from it. `trust proxy` is already `1` for Express;
  oidc-provider needs its own `provider.proxy = true` (set) so it sees `https`
  and the public host. Cookie `secure` follows.
- SWAG/nginx: pass `/mcp`, `/oauth/`, `/interaction/` and `/.well-known/`
  (at least `oauth-protected-resource/mcp` and `oauth-authorization-server`) to
  the backend, with `X-Forwarded-Proto/Host`, `Host` unchanged, and buffering
  off for `/mcp` (the response is an SSE-shaped stream). The frontend nginx
  today proxies only `/api/`, so its SPA fallback would answer
  `/.well-known/*` with `index.html`: add the paths before the fallback.
  `/interaction/` shares a path with an SPA page only if we choose the SPA
  consent route; then use `/oauth-consent/:uid` for the SPA and keep the
  backend's under `/api`.
- `hostHeaderValidation([hostname])` on `/mcp` compares the `Host` header with
  the public hostname (port-agnostic), so the proxy must forward the real
  `Host` (nginx `proxy_set_header Host $host`), not the upstream name; with the
  upstream name it 403s every request. It is DNS-rebinding protection for
  servers on localhost; behind a proxy on a real hostname it is optional with a
  bearer-only endpoint, but cheap. `createMcpExpressApp` was not used because the
  app already has its own `express()` (its default localhost-only host check
  would 403 a real hostname unless `allowedHosts` is given).
- The `Origin` check (`originValidation`) wasn't added: bearer-only requests from
  non-browser clients send no `Origin`.
- Helmet adds `Strict-Transport-Security` and `upgrade-insecure-requests`;
  harmless on https, and `localhost` counts as secure for Chrome.
- The existing global `rateLimiter` and `cors({ origin: corsOrigin })` apply to
  `/mcp` and `/oauth` too. CORS doesn't affect non-browser clients; browser
  based MCP clients would need CORS on `/oauth/*` and `/.well-known/*`
  (oidc-provider and the metadata router send their own CORS headers for the
  discovery, `jwks` and `token` routes). DCR (`/oauth/reg`) should get its own
  tighter limit.
- Mount order in the spike: after the session middleware, so `/mcp` also loads
  the session from MySQL (harmless: no cookie, no session, no query). For the
  real build mount `/mcp` and `/.well-known` before the session middleware and
  `/oauth` + `/interaction` after it.

## Suggested test

One API/Playwright spec using the saved passkey session: the unit-ish parts
(verifier: wrong audience, wrong issuer, expired, missing scope) in
`eb-backend/test/` with a locally signed JWT; the flow test with the
`@modelcontextprotocol/client` code from `spike-client/run.mjs`, taking the
session cookie from the saved Playwright storage state instead of a DB insert.
CIMD can't be tested over loopback (see above); cover it with DCR and verify CIMD
once by hand against the real hostname.

## Running the spike

MariaDB container `eb-oauth-mysql` on 13596, backend 13193
(`spike-client/start-backend.sh`, with `SPIKE_ALLOW_LOCAL_FETCH=1 CERT=...` for
CIMD), `tests/fixtures/seed.sql` plus one `user` row, then
`COOKIE=$(node mkcookie.cjs) MODE=dcr|cimd node run.mjs` and `C=... ./checks.sh`.
Containers and servers were removed afterwards. `spike-client/node_modules` is
not committed (`npm install` there).
