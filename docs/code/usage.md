# Usage analytics

> An area guide: how this part of the code works now. Start from [AGENTS.md](../../AGENTS.md) (the rules for all code); another area named in quotes is in its [list of area guides](../../AGENTS.md#area-guides). Update this file in the same commit as a change to the area.

Whether the hosted households use the app, and which pages: **Last opened**, **Active this week** and **Activity** on the [admin page](../ops/hosting-households.md#the-admin-page) (Kristian, 2026-12-29).

**Only on the hosted households.** `docker-compose-household.yml` sets `USAGE_ANALYTICS`, and nothing else does: a self-hosted install, dev and prod keep the table empty. The app still sends nothing home.

**Why not Plausible,** which counts the website's visits: the households' addresses are often family names, it can't tell that someone came back on another day, and it would be a second service that hears from a budgeting app.

**What is kept:** the table `pageVisit` (migration 040), in the household's own database: a row per user, page and day of the user's own calendar, with how often and when last. Only a page's name, never an address, an amount or anything typed. Visits older than 90 days are deleted as new ones come in, and backups leave the rows out (`EMPTY_TABLES` in `scripts/backup.sh`), so a restore starts the count again. Removing a user removes theirs. The website's Privacy page says in general terms that usage is counted: anything more that is counted must still fit what it says.

**The browser:** `Hooks/usePageVisits.js`, in `MainLayout`, sends `POST /api/usage { page, today }` when a page opens while signed in, and when the app is looked at again after half an hour out of sight (an installed app stays open for days). `utils/visitedPage.js` gives the name; an address it doesn't know isn't sent. The answer's `enabled: false` stops it until the next load, and a failure is ignored. The sample budget sends nothing.

**The server:** `Routes/Usage.route.js` and `db/queries/PageVisit.queries.js`. No route reads the visits.

**The admin page:** `readUsage` in `scripts/households.mjs` reads every household's table through the households' MariaDB container, in one go: totals per day and per page, and how many people, not who. The page asks for it after the list (`GET /api/usage`), so a slow or failed answer never holds up the rest. A household on a version before 2.57.26 shows no usage.

**Tests:** `eb-backend/test/pageVisit.test.js`, `eb-backend/test/householdsAdmin.test.js`, `eb-frontend/src/utils/visitedPage.test.js`, and one each in `tests/specs/api.spec.js` and `pages.spec.js` (the e2e backend counts).
