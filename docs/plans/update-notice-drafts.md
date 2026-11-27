# Update notice: text drafts for review

**Status: drafts for review (27 Nov 2026).** Nothing here is applied yet.
Once you're happy with them, they go into README.md and AGENTS.md, and this
file is deleted.

## 1. README: the privacy paragraph

The new clause is in bold (the bold is only here, to show what changed).

> **Your data stays yours.** It runs on your own computer, and your budget
> lives there: no account with us, no ads, no tracking, nothing to sell to
> anyone. It only talks to others for the extras you turn on: the AI
> assistant sends your questions, and the parts of the budget it needs to
> answer them, to the AI provider you choose (or to none, with a model on your
> own computer through Ollama); the Portfolio looks up prices on Yahoo Finance
> by stock symbol; and Tailscale, if you use it for a web address, passes your
> encrypted connection along without being able to read it. **Once a day it
> also asks GitHub whether a newer version is out. Nothing about you or your
> budget is sent, and you can turn the check off in Settings > Display.**

Strictly speaking, the update check isn't an extra you turn on: it's on by
default. So it gets a sentence of its own after the list, rather than one
more item in it.

## 2. README: "Updating" (the section the notice's link opens)

> ### Updating
>
> When a newer version is out, the version number in the top bar (for
> example **v2.28.0**) gets an orange dot. Click it to see which version is
> new.
>
> To update, run the Quick start's `docker run` command again, in the same
> folder. It downloads the new version and restarts the budget. Your data and
> your settings (the `.env` file) stay as they are.
>
> If you built it from the source:
>
> ```bash
> git pull
> ./scripts/setup.sh
> ```
>
> An update can change how the budget stores its data, and those changes are
> made when it starts. Make a backup first (see "Backups").
>
> To check for updates, the budget asks GitHub once a day which versions are
> published. Nothing about you or your budget is sent. You can turn this off
> in **Settings > Display**, under "Check for updates". The setting is saved
> for everyone who uses this budget.

Notes:
- The link in the notice ends in `#updating`, so the heading has to stay
  "Updating".
- Once the backups and auto-updates plan is built, "Make a backup first"
  will change: the update makes one itself.

## 3. AGENTS.md: a new paragraph in "Self-hosting" (under "Environment Variables")

> **Update notice:** while `appSettings.updateCheck` is on (migration 027: a
> one-row table for the whole install, `appSettingsID` always 1; on by
> default), `Services/updateCheck.service.js` asks GHCR for the tags of the
> published frontend image. It does this when the server starts and once a
> day (an hour later after a failure), using the registry's anonymous token,
> so only a public image answers. It keeps the highest version tag in memory
> (`highestVersion` in `utils/version.js`), so no page ever waits for it.
> `GET /api/updates` answers `{ enabled, latest }`. `PATCH /api/updates`
> (`{ enabled }`) saves the switch and checks again (turning it off clears
> `latest`). The main layout loader reads both values. In the top bar,
> `Components/Topbar/UpdateNotice.jsx` shows the version: plain while
> `isNewerVersion(latest, current)` (`src/utils/version.js`) is false;
> otherwise with an orange dot, a tooltip, and a box that says how to update
> and links to the README's "Updating". Settings > Display has the "Check
> for updates" switch (`UpdateCheckSwitch`). `UPDATE_SOURCE=mock` (the e2e
> backend) answers 1.0.0 without a request. The page test fakes a newer
> version with `page.route`. The variable isn't in the compose files: only
> the tests use it.

Also in AGENTS.md:
- In "Environment Variables", backend: add "optional `UPDATE_SOURCE`
  (`mock` only, for the e2e backend)".

## 4. Tests and screenshots

What ran here (`@layout|@settings`, then `@settings` again):

- **Pass:** the page test (the dot and the box); the API test; the
  switch's interaction test. The switch test found a real problem: the
  switch only moved once the server had answered and the page had reloaded
  its data, so a click looked as if nothing happened. It now moves at once
  and goes back if the save fails. Its description is now a paragraph of
  its own for screen readers.
- **The Display ARIA snapshot** is updated and committed: the switch and
  its description. ARIA snapshots don't depend on fonts.
- **The screenshots, not re-recorded here.** 4 change for real: Settings >
  Display is taller because of the switch (the pages test, and the cover,
  inner and desktop screens). The new desktop page:
  `/tmp/claude-0/-home-user-ReactEnvelopeBudget/35ca51e3-741c-5268-939a-8c9f0d00ffb6/scratchpad/settings-display-with-switch.png`
  23 more fail only because of this sandbox's fonts (a few hundred pixels at
  the edges of letters, no change in layout). Baselines recorded here would
  carry those fonts and fail on your machine, so please re-record on yours:
  `TEST_TAGS='@settings' yarn test:update` in `tests`. Look at the four
  Display images before you commit them.
- **Not caused by this change:** a Budget Config undo test reads the
  transfers before the undo's second request has finished. It's now in
  KNOWN_ISSUES.md ("Tests").
