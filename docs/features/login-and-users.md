# Sign-in rework, users and one-time links

**Status: shipped** in 2.21.0 (2026-11-21). How it works now: AGENTS.md ("Authentication"). The text below is the plan as approved, with the decisions in "Decided" at the end.

The app has one shared budget. Users are members of a household who share it:
the budget tables have no `userID`, and only the assistant's tables are per
user. Today sign-in asks for an email first and then a passkey, a legacy
path (`passport-fido2-webauthn`) is still wired in, registration is open only
while the `user` table is empty, and nothing in the app lists or manages
users or passkeys. This plan:

1. **Phase 1:** reworks sign-in so it starts with the passkey (usernameless,
   discoverable credentials, plus autofill) and removes the legacy path.
2. **Phase 2:** adds Settings > Users with one-time invite and reset links.
3. **Phase 3:** adds "Your passkeys" (list, add, rename, remove).

Passkeys have been created with `residentKey: "required"` from the start, so
every stored passkey is discoverable and phase 1 needs no re-registration.

## Rules for the phases

- One commit per phase, message ending with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. No push, no
  merge, no version bump. `docs/status.md` and `KNOWN_ISSUES.md` are left to
  the reviewer.
- `AGENTS.md` "Authentication" is updated in the same commit as the change
  it describes (and "Environment Variables" for the new limit).
- No new dependency. Removing `passport-fido2-webauthn` and `base64url` is
  approved.
- Checks run in each phase: `yarn lint` and `yarn test` in `eb-backend` and
  `eb-frontend`. The Playwright suite and `yarn test:update` are not run;
  the specs are written or adjusted and the reviewer runs them once after
  merging. No dev servers, no `pgrep` wait loops.
- If the code doesn't fit the plan, stop and report instead of working
  around it.

## Screens

### Sign-in (phase 1)

Same places as today: the modal `Login` that `MainLayout` opens for any 401
(`setSignedOutHandler`, revalidate on success, the page stays where it was)
and the `/login` route (goes to the Dashboard on success). Shown while
registration is closed:

```
        [lock]
   Sign in to Envelope Budget

   [  (key) Sign in with passkey  ]      <- contained, full width, focused

   ───────── or ─────────

   Email or username [______________]    <- autocomplete="username webauthn"
                     [ Continue ]        <- outlined

   Lost your passkey? Ask someone in your household for a reset link
   (Settings > Users).
```

- **Sign in with passkey** asks the backend for options without an email
  (`allowCredentials: []`) and calls `startAuthentication`. The browser
  shows every passkey it has for this site, on this device, a synced
  manager, or a phone over the QR code.
- **Autofill:** while the dialog is open and
  `browserSupportsWebAuthnAutofill()` says yes, a conditional request
  (`startAuthentication({ optionsJSON, useBrowserAutofill: true })`) runs
  in the background, so the field's autofill list offers the passkeys.
  Only one WebAuthn request can be pending at a time: `@simplewebauthn/browser`
  cancels the earlier one when a new one starts (its
  `WebAuthnAbortService`), so the button and Continue simply start theirs,
  and the autofill request starts again after one fails or is dismissed.
  Closing the dialog cancels it (`WebAuthnAbortService.cancelCeremony()`).
- **Email path:** Continue sends the email; the options then list that
  user's passkeys in `allowCredentials`, which narrows the browser's list on
  a shared device. The field starts filled with the last username that
  signed in on this browser (`localStorage` key `lastSignInName`, read and
  written in `try`/`catch`, `Pages/Login/lastSignInName.js`), set after
  every successful sign-in.
- **Prompting on open:** each time the sign-in screen opens it tries one
  discoverable request (empty `allowCredentials`) by itself. A refusal
  (`NotAllowedError`, a dismissed sheet, a browser that wants a user
  gesture) or any other failure of that automatic try is silent: no alert,
  nothing on screen changes. Then the autofill request starts. The focused
  button stays for a second try. The automatic try changes nothing on
  screen while it runs, so a screenshot can't catch it half-way.
- **One request at a time:** every options and verify call of the sign-in
  screen goes through one queue (`passkeyCeremonies.js`), so a click never
  sends its options while an earlier request's options or verify is still
  on its way (the session holds one pending challenge, and a late answer
  would replace the click's). A ceremony that a newer one replaced stops
  before calling the browser.
- Errors show in the same `Alert` as today. A cancelled prompt
  (`NotAllowedError`) shows "Sign-in was cancelled." instead of the
  browser's long text.

### Register (phase 1; the first account only)

Shown instead of the sign-in card while `GET /api/register/open` says
`open` (no user yet), with no toggle between the two. A proper layout
rather than a changed title:

```
   Set up Envelope Budget
   Nobody has an account yet. The first account starts the budget;
   you can invite the rest of your household later from Settings > Users.

   (1) Choose an email or username        [______________]
   (2) Create a passkey
       Your device asks for your fingerprint, face or screen lock.
       Nothing to remember and nothing to type next time.
   (3) Start budgeting

   [  (key) Create passkey  ]
```

A vertical `Stepper` (Material UI, already a dependency) or a plain list of
numbered rows; the step text is static, not interactive. The same
component, `Pages/Login/PasskeySetup.jsx`, is used by the link page below
with other text and without the email field.

### Invite and reset landing page (phase 2)

A top-level route `/link`, beside `/login` and outside `MainLayout` (so no
loaders run and no sign-in dialog opens over it). The link is
`<origin>/link#<token>`: the token is in the fragment, which browsers never
send to a server, so it stays out of nginx, SWAG and morgan logs and out of
`Referer` headers (helmet already sends `Referrer-Policy: no-referrer`).
The page reads `location.hash`, removes it from the address bar
(`history.replaceState`), and asks `POST /api/link/info`:

- **Invite:** "<inviter> invited you to the household's budget. Create a
  passkey for **<email>** to join." and the Create passkey button.
- **Reset:** "Set up a new passkey for **<email>**. Your old passkeys stop
  working once the new one is saved, you are signed out on your other
  devices, and connected apps (Claude Code, ...) must connect again." and
  the button.
- **Already signed in** (as someone else): a line "You're signed in as X;
  continuing signs you in as <email>."
- **Expired, used or unknown:** "This link has expired" / "This link was
  already used" / "This link isn't valid", plus "Ask someone in your
  household for a new one." and a link to sign in.
- On success it goes to the Dashboard, signed in as the link's user.

### Settings > Users (phases 2 and 3)

A new tab, "Users", between Vendors and Assistant: `Pages/Settings/UserSettings.jsx`.
Plain lists like Connected apps (no Data Grid: a few rows, no editing in
cells, and no undo; see "Not undoable" below).

- **Household** (phase 2): one row per user: email, "Joined <date>",
  "<n> passkeys, last sign-in <date>" and "You" on your own row. Row
  actions: **Reset link** (not on your own row) and **Remove** (not on your
  own row, and not when only one user is left), with a confirm dialog
  ("Remove X? They are signed out everywhere and can only come back with a
  new invite. Their assistant conversations and notes are deleted. The
  budget is not changed.").
- **Invite someone** button: a dialog asking for their email or username,
  then showing the link in a read-only field with **Copy** (`navigator.clipboard`)
  and "Works once, until <time>. Anyone with the link can join, so send it
  only to them." The link is shown only this once (only its hash is
  stored).
- **Open links:** links not yet used or expired: kind, for whom, created by,
  expires, **Cancel**.
- **Your passkeys** (phase 3): your passkeys with name (or "Passkey"),
  "Added <date>", "Last used <date>", a "Synced" chip when the passkey is
  backed up, "Signed in with it" on the one this session signed in with; actions
  Rename and Remove (disabled on your only passkey); an **Add a passkey**
  button. The top bar's account menu item "Register Passkey" becomes "Your
  passkeys", a link to this tab.

On phones a row's buttons wrap below its text, and the link dialog is full
screen below 600px, like the app's other dialogs.

## API

All handlers use `asyncHandler`, refuse bad input with `ApiError`, and read
bodies through a `<thing>FromBody` built on `pickColumns`. User, credential
and link rows are written with `querySql`, not the `table*` helpers, so no
SSE event carries them (as with the assistant's tables).

### Public (in `Routes/Auth.route.js`, before the `/api` gate)

| Route | Body | Answer |
| --- | --- | --- |
| `POST /api/login/passkey/options` | `{ email? }` | WebAuthn request options (no `legacy` wrapper any more). Without an email `allowCredentials` is empty. With an unknown email it is empty too (accepted, as today). The challenge and the expected `userID` (email path only) go in `req.session.pendingPasskeyAuthentication` with a time; it is refused after 5 minutes. |
| `POST /api/login/passkey/verify` | the `AuthenticationResponseJSON` | `{ success: true, userEmail }`. Looks the credential up by its ID (`externalID`, now unique), checks that `response.userHandle` equals the stored `userHandle`, that the user matches the email path's user if there was one, then `verifyAuthenticationResponse` (counter, origin, RP ID); updates the counter, `credentialLastUsed` (and in phase 3 `credentialBackedUp`), stores the credential's ID in the session (`req.session.passkeyID`, for phase 3) and calls `req.login`. Unknown credential, wrong handle or failed check: 401 "Passkey not recognised" (one message for all). |
| `GET /api/register/open` | | `{ open }`, unchanged. |
| `POST /api/register/passkey/options` | `{ email }` | Only while no user exists, else 401 (as today). The signed-in branch moves to `POST /api/passkeys/options`. |
| `POST /api/register/passkey/verify` | the `RegistrationResponseJSON` | `{ success: true, userEmail }`; creates the first user and its passkey and signs in. |
| `POST /api/link/info` (phase 2) | `{ token }` | `{ kind: "invite" \| "reset", email, createdBy, expires, signedInAs }`; 400 for a malformed token, 404 "This link isn't valid", 410 "This link has expired" / "This link was already used". |
| `POST /api/link/passkey/options` (phase 2) | `{ token }` | Registration options for the link: an invite gets a new random user handle (400 if the name has an account by now), a reset the user's existing one (from any of their passkeys) and no `excludeCredentials`, so a device that still holds a broken entry for the user replaces it. Pending state: `{ challenge, linkID, kind, email, userID, userHandle, time }`. |
| `POST /api/link/passkey/verify` (phase 2) | the `RegistrationResponseJSON` | `{ success: true, userEmail }`; see "Using a link" below. |
| `POST /api/logout` | | unchanged. |

The legacy `POST /api/login/public-key` and `POST /api/login/public-key/challenge` are deleted.

### Behind the `/api` gate

| Route | Body | Answer |
| --- | --- | --- |
| `POST /api/passkeys/options` (phase 1, moved) | | Registration options for the signed-in user: their user handle, `excludeCredentials` of their passkeys. |
| `POST /api/passkeys/verify` (phase 1, moved) | the `RegistrationResponseJSON` plus optional `credentialName` (phase 3) | `{ success: true }`. |
| `GET /api/passkeys` (phase 3) | | `[{ passkeyID, name, created, lastUsed, backedUp, current }]`, own passkeys only. |
| `PATCH /api/passkeys/:id` (phase 3) | `{ credentialName }` (`passkeyFromBody`: `nullable(text(64))`) | the row; 404 if not yours. |
| `DELETE /api/passkeys/:id` (phase 3) | | `{ passkeyID, rpID, userHandle, credentialIDs }` (the last three for the browser's signal, below); 400 on your only passkey, 404 if not yours. Ends the other sessions that signed in with it (not the one asking) and closes their event streams. |
| `GET /api/users` (phase 2) | | `[{ userID, userEmail, createdAt, passkeys, lastSignIn, you }]`. |
| `DELETE /api/users/:id` (phase 2) | | `{ userID }`; 400 for yourself ("Ask someone else in your household to remove you.") or for the last user, 404 unknown. See "Removing a user". |
| `POST /api/users/invites` (phase 2) | `{ userEmail }` (`inviteFromBody`: `text(255)`, trimmed, required) | `{ linkID, token, expires }`; 400 if a user or an open invite already has that email. Cancels nothing else. |
| `POST /api/users/:id/reset` (phase 2) | | `{ linkID, token, expires }`; 400 for yourself ("Use Your passkeys to add one."), 404 unknown. Cancels that user's previous open reset link. |
| `GET /api/users/links` (phase 2) | | open links: `[{ linkID, kind, email, createdBy, created, expires }]`. |
| `DELETE /api/users/links/:id` (phase 2) | | `{ linkID }`; 404 unknown or already used. |

The frontend builds the URL from the token (`${window.location.origin}/link#${token}`):
the backend only knows its public origin when MCP is on (`PUBLIC_URL`).

### Modules

- `Services/passkey.service.js`: the WebAuthn ceremonies (sign-in, first
  registration, link registration, add a passkey), using
  `@simplewebauthn/server` as today.
- `Services/passport.service.js`: only `serializeUser` and
  `deserializeUser`. **Deserialize now reads the user from the database**
  (`SELECT userID, userEmail FROM user WHERE userID = ?`) and answers
  `false` for a removed user, so a removed user's session stops working on
  its next request without depending on the session row being deleted.
- `Services/auth.service.js`: only `logout` (or folded into the route file
  if nothing else is left).
- `db/queries/User.queries.js` (extended: list, remove, end sessions),
  `db/queries/PasskeyLink.queries.js` (phase 2), `db/queries/Passkey.queries.js`
  (phase 3). Routes `Routes/Users.route.js` (phase 2) and
  `Routes/Passkeys.route.js` (phase 1 for options/verify, phase 3 for the
  rest), exported from `Routes/index.js`.
- `utils/linkToken.js` (phase 2): `newLinkToken()`, `hashLinkToken(token)`,
  `parseLinkToken(value)` and the pure `linkProblem(link)`.
- Frontend: `Pages/Login/Login.jsx` (shell: modal or page, register or sign
  in), `SignInForm.jsx`, `PasskeySetup.jsx`, `passkeyCeremonies.js` (the
  options, `startAuthentication`/`startRegistration` and verify calls),
  `lastSignInName.js`; `Pages/PasskeyLink/` (phase 2);
  `Pages/Settings/UserSettings.jsx` and `PasskeySettings.jsx` (phase 3).

## Migrations

`setupDatabase.sql` gets the same schema in each phase, and `schemaVersion`
in `db.js` goes up by one per migration.

**017-passkeySignIn.sql (phase 1), schemaVersion 18**

- `DELETE FROM publicKeyCredential WHERE webAuthnPublicKey IS NULL;` (the
  legacy rows; the user confirmed none are in use), then drop the legacy
  `publicKey` column and make `webAuthnPublicKey` `NOT NULL`.
- `externalID` becomes `UNIQUE` (sign-in now finds the credential by its
  ID alone; the registration code already refuses a duplicate).
- `credentialLastUsed TIMESTAMP NULL`.
- The foreign key to `user` is re-created with `ON DELETE CASCADE`, like the
  assistant tables, so removing a user removes their passkeys.

**018-passkeyLinks.sql (phase 2), schemaVersion 19**

```sql
CREATE TABLE passkeyLink
(
	linkID			MEDIUMINT		NOT NULL	AUTO_INCREMENT	PRIMARY KEY,
	linkTokenHash	CHAR(64)		NOT NULL	UNIQUE,	-- SHA-256, hex
	linkKind		VARCHAR(6)		NOT NULL,			-- 'invite' or 'reset'
	linkEmail		VARCHAR(255),						-- invite: the new user's email or username
	linkUserID		MEDIUMINT,							-- reset: whose passkeys
		CONSTRAINT passkeyLink_fk_user FOREIGN KEY(linkUserID)
		REFERENCES user(userID) ON DELETE CASCADE,
	linkCreatedBy	MEDIUMINT		NOT NULL,
		CONSTRAINT passkeyLink_fk_createdBy FOREIGN KEY(linkCreatedBy)
		REFERENCES user(userID) ON DELETE CASCADE,
	linkCreated		TIMESTAMP		NOT NULL	DEFAULT CURRENT_TIMESTAMP,
	linkExpires		TIMESTAMP		NOT NULL,
	linkUsed		TIMESTAMP		NULL
);
```

Removing a user deletes the links they created as well as reset links for
them. Creating a link deletes rows that expired more than 30 days ago (as
attachment uploads tidy up unclaimed ones), so the table stays small but a
recently used link still answers "already used" rather than "isn't valid".
Times are compared in SQL with `NOW()` (the test backend pins it).

**019-passkeyNames.sql (phase 3), schemaVersion 20**

`credentialName VARCHAR(64) NULL` and `credentialBackedUp BOOLEAN NOT NULL DEFAULT 0`
on `publicKeyCredential` (filled from `registrationInfo.credentialBackedUp`
and refreshed from `authenticationInfo.credentialBackedUp` at sign-in).

## Using a link (phase 2)

`POST /api/link/passkey/verify`, in one `transactionWrapper`:

1. `UPDATE passkeyLink SET linkUsed = NOW() WHERE linkID = ? AND linkUsed IS NULL AND linkExpires > NOW()`;
   anything but one affected row is 410 (used, expired or cancelled in the
   meantime). This conditional update is what makes a link single use, even
   with two tabs racing.
2. `verifyRegistrationResponse` against the pending challenge (done before
   the transaction, so a bad response doesn't use up the link).
3. **Invite:** insert the user (`linkEmail`; a duplicate is the plain 400
   from `errorHandler`) and the passkey. **Reset:** insert the new passkey
   with the user's existing handle, then delete the user's other passkeys.
4. Commit; for a reset, end the user's sessions (below); then `req.login`
   (passport 0.7 regenerates the session ID, so an earlier session in that
   browser, maybe another user's, is replaced).

**Does a reset remove the old passkeys? Yes.** A reset link is for someone
who can't sign in (lost or wiped phone, deleted passkey); a member who can
sign in adds a passkey under Your passkeys instead, which removes nothing.
Keeping the old passkeys would leave a lost or stolen device able to sign
in, and it would make a stolen reset link silent: the attacker would gain a
working passkey while the real user noticed nothing. Removing them, and
ending that user's sessions, makes a stolen link loud (the real user's
passkeys stop working, they ask for a new link, and that reset in turn
removes the attacker's passkey and sessions). The reset also deletes the
user's OAuth grants and tokens (the same `oauthStore` delete as removing a
user), so connected apps such as Claude Code must connect again; the reset
page says so before the button. Using the same user handle means a
synced password manager replaces its old entry for this site instead of
showing two.

## Removing a user (phase 2)

`DELETE /api/users/:id`, in one `transactionWrapper`:

1. `SELECT userID FROM user FOR UPDATE` locks every user row, then checks
   that the caller still exists, the target exists and is not the caller,
   and that more than one user is left. The lock matters: two members
   removing each other at the same moment must not both succeed, because a
   `user` table with no rows reopens registration to anyone who finds the
   site, with the whole budget behind it.
2. Delete the user. The cascades remove their passkeys (migration 017),
   links they made or that were for them (018) and their assistant
   conversations, notes and attachments (013 to 015). The budget is shared
   and has no `userID`, so nothing else changes. `assistantProvider` and
   `assistantModel` aren't per user and stay.
3. Delete their OAuth rows: `DELETE FROM oauthStore WHERE JSON_UNQUOTE(JSON_EXTRACT(payload, '$.accountId')) = ?`
   (grants, refresh tokens, authorization codes and the provider's own
   sessions all carry `accountId`; the signing key doesn't). Works whether
   or not MCP is on, since the table always exists.
4. After commit: end their sessions
   (`DELETE FROM sessions WHERE JSON_EXTRACT(data, '$.passport.user.id') = ?`;
   express-mysql-session's table, columns `session_id`, `expires`, `data`)
   and close their open event streams (`Events.route.js` keeps the
   `userID` beside each client and gets a `closeUserStreams(userID)`).
   Their open tabs then get a 401 and the sign-in dialog.
5. Access tokens are JWTs checked locally and live 10 minutes, so
   `makeVerifier` in `Assistant/mcp.js` also checks that `payload.sub`
   still exists (one query per MCP request), and `findAccount` in
   `oauth.js` answers `undefined` for a missing user so the provider
   refuses a refresh.

**Removing yourself is refused** (400, "Ask someone else in your household
to remove you."). A mis-click then can't lock you out, the last-user rule
stays simple, and someone leaving the household is removed by someone who
stays (decided).

Removing a passkey (phase 3) ends the other sessions that signed in with it
(`JSON_EXTRACT(data, '$.passkeyID')`, set at sign-in and at every
registration that signs in, from phase 1 on), so
removing a lost phone's passkey signs that phone out as well. Sessions
created before phase 1 don't carry it and simply expire within a week.

## Security rules

- **Tokens:** 32 bytes from `crypto.randomBytes` (256 bits), sent as
  base64url (43 characters). Only `SHA-256(token)` is stored; a plain hash
  is enough for a random 256-bit secret (a slow hash is for guessable
  passwords) and lets the lookup be an indexed equality. The token is
  returned once, in the create response, and never logged.
- **Expiry:** invites 24 hours, reset links 1 hour (two constants,
  `INVITE_HOURS` and `RESET_HOURS`).
- **Single use:** the conditional `UPDATE` above; a cancelled link is
  deleted. Creating a reset link cancels that user's earlier open one.
- **Validation:** `parseLinkToken` refuses anything that isn't 43 base64url
  characters with 400 before any query. Unknown, expired and used answer
  404 / 410 / 410 with distinct messages: knowing which only helps someone
  who already holds the token.
- **Pending ceremonies** in the session carry a time and are refused after
  5 minutes; each is deleted when used, as today.
- **Rate limiting:** a second `express-rate-limit` limiter (already a
  dependency) on the public `login/*`, `register/passkey/*` and `link/*`
  routes: `AUTH_RATE_LIMIT` per IP per 15 minutes, default 100, the e2e
  backend sets 100000. It limits guessing and, more usefully, the session
  rows an anonymous client can make by asking for options. A new backend
  variable, so it goes in `.env.example`, the three compose files
  (`AUTH_RATE_LIMIT: ${AUTH_RATE_LIMIT:-}`) and Portainer (the reviewer's
  part). `GET /api/register/open` is left out of it (asked each time the
  dialog opens).
- **CSRF:** unchanged stance. The cookie is `sameSite: "lax"`, so other
  sites' `POST`, `PATCH` and `DELETE` requests carry no cookie; the backend
  parses JSON only, so a cross-site form can't produce a body these routes
  accept; CORS allows only `CORS_ORIGIN` with credentials, and a JSON
  `Content-Type` needs a preflight. Every state change is a `POST`,
  `PATCH` or `DELETE`, including the link page's calls (the token goes in
  the body, never a `GET` query). Login CSRF (signing a victim into the
  attacker's account) would need the challenge in the victim's session,
  which another site can't read.
- **A leaked invite link** lets whoever opens it first, within 24 hours,
  become a full member: read and change the whole budget, invite others,
  and remove other members (all but one). That is the cost of "any member
  can manage users"; the guards are the expiry, single use, the
  Cancel button, showing the link once with a warning, and the Household
  list showing who joined when. A leaked reset link gives the same access
  as that user and locks the user out, which they notice (see above).
- **Removing a user** ends their sessions, event streams, OAuth grants and
  tokens (within the 10-minute JWT lifetime, closed by the verifier check)
  and their passkeys; a removed user's passkey then answers "Passkey not
  recognised".
- **Not undoable:** user removal, links and passkey changes are not undo
  steps (a removed user's passkeys can't be restored), and the confirm
  dialogs say so where it matters. `AGENTS.md` "Undo and redo", "Not
  covered" gets a line.
- **User verification** stays `preferred` (no change in this plan).

## What the legacy removal deletes (phase 1)

- Backend dependencies `passport-fido2-webauthn` and `base64url`. Checked:
  `base64url` is used only by `auth.service.js`'s legacy challenge (the
  `"base64url"` in `passkey.service.js` is Node's `Buffer` encoding, not the
  package). Their own dependencies (`cbor`, `cose-to-jwk`, `jwk-to-pem`,
  `jws`, `clone`) leave `yarn.lock` with them. `passport` stays for the
  session, and with it `passport-strategy`, which `passport` itself needs.
- Frontend dependency `base64url`: nothing imports it (`assertion-login.js`
  imports the local copy `Pages/Login/base64url.js`), so it goes too.
- `Pages/Login/base64url.js`, `assertion-login.js` and
  `attestation-register.js` (replaced by `passkeyCeremonies.js`).
- In `passport.service.js`: `WebAuthnStrategy`, `verify` and `register`. In
  `auth.service.js`: `passportCheck`, `getChallengeFrom`, `admitUser`,
  `denyUser`. In `Auth.route.js`: the two `login/public-key` routes and
  `SessionChallengeStore`.
- The `legacy` flag of the options response, and the frontend branch for it.
- The legacy rows and the `publicKey` column (migration 017).
- Docs: `AGENTS.md` "Authentication" (the legacy line), and the README and
  user guide's sign-in wording in phase 1, the Users tab in phase 2.

## Tests

Following AGENTS.md "Which test goes where". API tests must not insert
rows, so every API check below is a refusal that happens before any
`INSERT`, or a read.

**Unit (backend, `eb-backend/test/`):**

- `linkToken.test.js` (phase 2): token length and alphabet, two tokens
  differ, hash is 64 hex characters and stable, `parseLinkToken` refusals,
  `linkProblem` for unknown, expired, used and valid rows (expiry can't be
  reached in the e2e backend, whose clock is pinned).
- `passkeyBodies.test.js` (phases 2 and 3): `inviteFromBody` and
  `passkeyFromBody`.
- The existing `mcp.test.js` gets a case for the verifier refusing a token
  whose user is gone (with a stub lookup).

**Unit (frontend, Vitest):** `lastSignInName.test.js` (storage that
throws), `linkUrl.test.js` (`linkUrl(token)`), and the text of a passkey
row if it has any logic (`passkeyText.js`).

**API (`specs/api.spec.js`, tag `@login` or `@settings`):**

- Phase 1: login options without an email have an empty
  `allowCredentials`; with the test user's email they list one; there is
  no `legacy` key; verify with a made-up credential is 401 and with no
  pending challenge is 400; `POST /api/login/public-key` and
  `.../challenge` are 404; `POST /api/register/passkey/options` is 401
  while a user exists; `POST /api/passkeys/options` is 401 without the
  session.
- Phase 2: `GET /api/users` lists the test user with `you: true`;
  removing yourself and an unknown user are 400 and 404; reset for
  yourself is 400; an invite for the test user's email is 400 (checked
  before the insert); an empty email is 400; `link/info` with a malformed
  token is 400 and with an unknown one 404; `link/passkey/options` with an
  unknown token is 404; every `users*` route is 401 anonymously.
- Phase 3: `GET /api/passkeys` lists one, with `current: true` (the saved
  session comes from setup's registration, which stores `passkeyID` like a
  sign-in does); deleting your only passkey
  is 400; a `credentialName` over 64 characters is 400; another user's or
  an unknown ID is 404; all 401 anonymously.

**Page tests:**

- **The prompt on open, deterministically.** The automatic try never
  changes the screen, so the signed-out screenshots and ARIA snapshots
  (no virtual authenticator, or one without a passkey) look the same
  whether it is still pending, refused or replaced by autofill. Where a
  test should be signed in, it adds the saved passkey before the screen
  opens and `signIn(page)` just waits: the virtual authenticator answers
  the automatic try at once (`automaticPresenceSimulation`). Where a test
  needs the screen to stay (the button, the Continue path, logging out),
  the authenticator has no passkey while the screen opens (added empty, or
  emptied with `WebAuthn.clearCredentials` before Logout), so the
  automatic try can't sign in; the test then adds the saved passkey and
  clicks (`signInWithButton(page, { email })`). The click starts a new
  request, which cancels whatever the automatic try or autofill left
  pending, and the queue keeps their calls apart, so the outcome doesn't
  depend on whether Chromium refuses the passkey-less request at once or
  leaves it pending. No test-only switch in the app.
- `support/passkey.js`: `submitLoginForm` becomes `signIn(page)` (waits for
  the automatic sign-in) and `signInWithButton(page, { email })` (the
  button, or with `email` the Continue path), plus
  `registerFirstUser(page, email)` for the new Register screen.
  `savePasskey` keeps saving `credentials[0]`: each virtual authenticator
  holds one passkey, so tests that add a passkey or a user use a second
  authenticator in their own context and never save it.
- `global.setup.js`: registers through the new screen.
- `specs/login.spec.js`: the three sign-in tests through the button, one
  through Continue, one checking the field is filled with the last name
  after a sign-in, `/login` going to the Dashboard, and "registration is
  closed" checking the Register screen isn't shown. Screenshot `sign-in.png`
  re-recorded.
- `specs/interactions.spec.js` (`openObserver` uses `signIn`). Phase 2, one
  serial test after the existing ones, tags `@settings` and `@login`:
  invite in Settings > Users, read the link from the dialog, open it in a
  context with no cookies and a fresh authenticator, join, land on the
  Dashboard; the link opened again says "already used"; the first user
  sees the new member; a reset link for them, used in a third context,
  makes the second context's passkey answer "Passkey not recognised" and
  signs the second context out; Cancel removes an open link; Remove signs
  the new member's context out (next request is a 401, the sign-in dialog
  opens). Phase 3, tag `@settings`: in a context with the saved session
  and a fresh authenticator, Add a passkey, rename it, sign in with it in a
  new context, remove it (that context is signed out); the only remaining
  passkey's Remove is disabled.
- `specs/pages.spec.js`: Settings > Users key values, ARIA snapshot and
  screenshot (phase 2: Household and no open links; phase 3: Your
  passkeys). Every Settings page's ARIA snapshot changes with the new tab.
- `support/responsive.js`: a `settings-users` page, so the layout and
  screen projects cover it; `specs/responsive-screens.spec.js` sign-in
  dialog re-recorded for the three devices.
- Not testable in Playwright: autofill (conditional mediation needs the
  user to pick from the browser's list), the QR-code/phone path and the
  browser's signal API. They are checked by hand on Chrome (desktop and
  Android) and Safari before the phase is called done.

## Effort

| Phase | What | Effort |
| --- | --- | --- |
| 1 | Sign-in rework (backend options/verify, deserialize check, rate limit, migration 017), sign-in and Register screens, legacy removal, moved add-passkey route, spec and helper changes, docs | Medium-large: about a day |
| 2 | Links (migration 018, token utils, link routes and landing page), Users routes and tab, removal (lock, OAuth, sessions, streams, MCP verifier), tests, docs | Large: about a day and a half |
| 3 | Your passkeys (migration 019, list/rename/remove routes, session ending per passkey, add dialog, signal), tests, docs | Medium: about half a day |

## Decided (2026-11-20)

1. **Prompt on open:** try once each time the sign-in screen opens, silently
   on a refusal, then autofill; the focused button stays. Tests as in
   "The prompt on open, deterministically".
2. **Link lifetime:** invites 24 hours, reset links 1 hour.
3. **Unknown email on the email path:** the disclosure stays as today.
4. **Removing yourself:** refused.
5. **Reset and Connected apps:** a reset also deletes that user's OAuth
   grants and tokens; the reset page says connected apps must reconnect.
6. **Invitee's name:** the inviter types it; the invitee can't change it.
7. **Passkey names:** chosen by the user; no AAGUID list.
8. **Signals:** only `signalAllAcceptedCredentials` after removing a
   passkey (phase 3).

## Later

- `signalUnknownCredential` when sign-in answers "Passkey not recognised",
  so a supporting password manager hides a passkey the server no longer
  knows. Needs the backend to tell that failure apart in its answer.
