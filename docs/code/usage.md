# Usage analytics and errors

> An area guide: how this part of the code works now. Start from [AGENTS.md](../../AGENTS.md) (the rules for all code); another area named in quotes is in its [list of area guides](../../AGENTS.md#area-guides). Update this file in the same commit as a change to the area.

Whether the hosted households use the app, which pages, what their assistant costs Kristian and what breaks for them: **Last opened**, **Active this week**, **Assistant this month** and **last month**, **Activity** and **errors this week** on the [admin page](../ops/hosting-households.md#the-admin-page) (Kristian, 2026-12-29; the errors 2026-12-30).

**Only on the hosted households.** `docker-compose-household.yml` sets `USAGE_ANALYTICS`, and nothing else does: a self-hosted install, dev and prod keep the tables empty. The app still sends nothing home.

**Why not Plausible,** which counts the website's visits: the households' addresses are often family names, it can't tell that someone came back on another day, and it would be a second service that hears from a budgeting app.

**What is kept:** the table `pageVisit` (migration 040), in the household's own database: a row per user, page and day of the user's own calendar, with how often and when last. Only a page's name, never an address, an amount or anything typed. The backend deletes visits older than 90 days when it starts and every day (`forgetDaily` in `Services/errorReports.service.js`), and backups leave the rows out (`EMPTY_TABLES` in `scripts/backup.sh`), so a restore starts the count again. Removing a user removes theirs. The website's Privacy page says in general terms that usage is counted: anything more that is counted must still fit what it says.

**The browser:** `Hooks/usePageVisits.js`, in `MainLayout`, sends `POST /api/usage { page, today }` when a page opens while signed in, and when the app is looked at again after half an hour out of sight (an installed app stays open for days). `utils/visitedPage.js` gives the name; an address it doesn't know isn't sent. The answer's `enabled: false` stops it until the next load, and a failure is ignored. The sample budget sends nothing.

**The server:** `Routes/Usage.route.js` and `db/queries/PageVisit.queries.js`. No route reads the visits.

## What the assistant costs

The households' assistant works on Kristian's key, so its tokens are counted for the cost, and nothing else: "I never want to see any messages" (Kristian, 2026-12-29).

**What is kept:** the table `assistantUsage` (migration 041), in the household's own database: a row per calendar month (UTC, like the provider's bill) and model, with the input, cached input, cache write and output tokens and the web searches. No user, no question, no answer. The rows are few and stay; they are in the backups, so a restore goes back to the counts of that day, and deleting the budget empties them.

**What is counted:** `modelSettings()` in `Assistant/model.js` gives every call on the model from server settings (id `env`) an `onStepEnd` that adds the call's usage (`db/queries/AssistantUsage.queries.js`): each step of a reply, and the conversation summaries written in the background. A model of the household's own provider is never counted, so a household that mixes both keys counts only what Kristian pays for. A step that is stopped halfway or fails isn't counted, since the provider sends its usage at the end.

**The cost** is worked out on the admin page's side, with `MODEL_PRICES` in `scripts/households.mjs`: dollars per million tokens for `gpt-6.2-sol` ([OpenAI's prices](https://developers.openai.com/api/docs/pricing), the same on Azure's global deployment) and $14 per 1,000 [Bing searches](https://www.microsoft.com/en-us/bing/apis), looked up on 2026-12-29. Change it when the households' model or its prices change; a model that isn't in it shows its tokens and "no price". It is an estimate, and the provider's bill is the real number: Azure bills Bing's own count of searches, a data zone deployment costs more, and so does a request of more than 272,000 input tokens.

## Errors

What broke for someone, so that a bug is known without anyone having to report it. Not a service like Sentry, for the same reason as Plausible.

**What is kept:** the table `appError` (migration 042), in the household's own database: a row per day, page or request, type of error, place in the code and app version, with how often and when last. Never the error's message, which can hold an envelope's name or an amount, and not who had it. `cleanError` in `db/queries/AppError.queries.js` turns anything that doesn't look like a type, a place or a version into "Unknown" or nothing. The Privacy page promises this, that nothing leaves the server and that errors are deleted after 90 days: the backend deletes them when it starts and every day (`forgetDaily`), and backups leave the rows out.

**What is counted,** by `kind`:

- `page`: a page that crashed, so that the error page (`Pages/Error/Error.jsx`) shows. The browser sends `POST /api/usage/crash` with `utils/crashReport.js`. Not an answer from the server (it counts its own), a page that isn't there, or a server that can't be reached. An error that doesn't take the page down isn't counted.
- `server`: a request that `errorHandler` answers with 500 or more, by its route ("PATCH /transaction/:id", never the address), and an assistant's tool that failed that way. What the user is told to correct is no error.
- `assistant`: a reply that failed, with the status the provider answered ("AI_APICallError 429"), on Kristian's key or the household's own.

`reportError` in `Services/errorReports.service.js` counts the last two. The version is the browser's (`x-app-version`, sent with each request), since the backend doesn't know its own.

**Finding the line:** a server's place is a file of `eb-backend` at that version. A page's place is in the built files, whose names change with their content: check out the version, run `yarn vite build --sourcemap hidden --outDir /tmp/maps` in `eb-frontend`, and look the position up in that file's `.map`. The build makes the same files each time, but the MUI license key is in one of them, so without the key that one has another name.

## Limits

What people try that the app can't do, so that a limit worth raising stands out. Apart from the errors: here the app works as meant and says so.

**What is kept:** the table `limitHit` (migration 043), in the household's own database: a row per day and limit, with how often and when last. The limit is one of a fixed list, so a file's name, an amount or anything typed doesn't fit, and it doesn't say who it was. Deleted after 90 days with the errors, and left out of the backups.

**What is counted:** `LIMITS` in `eb-frontend/src/utils/limits.js`: files the assistant doesn't take, by kind (a PDF, a spreadsheet), too big or too many; a bank file without transactions the import can read, or more than 500 to add; a range in a Budget Config formula; and pasted rows that don't fit on the page. `countLimit` sends `POST /api/usage/limit` where the message shows. Everyday messages, such as a name that is taken, aren't limits. A new one goes in `LimitHit.queries.js` too, and must fit what the Privacy page says.

## Reading it

**The admin page:** `readUsage` in `scripts/households.mjs` reads every household's table through the households' MariaDB container, in one go: totals per day and per page, and how many people, not who. The page asks for it after the list (`GET /api/usage`), so a slow or failed answer never holds up the rest. A household on a version before 2.57.26 shows no usage, one before 2.57.32 no assistant cost, one before 2.57.45 no errors, and one before 2.57.46 no limits.

**Tests:** `eb-backend/test/pageVisit.test.js`, `eb-backend/test/assistantUsage.test.js`, `eb-backend/test/errorReports.test.js`, `eb-backend/test/limitHit.test.js`, `eb-backend/test/householdsAdmin.test.js`, `eb-frontend/src/utils/visitedPage.test.js`, `crashReport.test.js` and `limits.test.js`, and in `tests/specs/api.spec.js`, `pages.spec.js` and `interactions.spec.js` (the e2e backend counts).
