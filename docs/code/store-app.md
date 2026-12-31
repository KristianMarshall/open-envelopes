# The store app

`store-app/`: an Expo app (npm, its own MIT licence) that shows a household's own site in a web view. Plan, store rules and reasons: [plans/app-stores.md](../plans/app-stores.md). The server images don't include it, and `eslint` and the e2e tests don't cover it; `npm test` runs its helpers' tests, and `.github/workflows/store-app.yml` builds an Android file for trying out.

- **What the app and the site agree on** is in two files, changed together: `store-app/src/siteLinks.js` and `eb-frontend/src/utils/storeApp.js`. An app from the store meets servers of any version, so add links and messages; don't change or remove one.
  - The user agent contains `OpenEnvelopesApp` (`inStoreApp()` on the site).
  - The site opens `openenvelopes://` links, which `BudgetScreen` catches: `sign-in`, `budgets` (the list), `passkeys` (Settings > Users in the browser, to add a passkey or delete the account) and `set-up` (the first account, in the browser). A passkey can't be made or used in the web view.
  - The site posts `{ type: "colours", topBar, page, lightText }` (`Topbar.jsx`) for the strips behind the phone's status and navigation bars.
- **Signing in** (`signIn.js`): see "The store app's sign-in" in [auth.md](auth.md). The web view keeps the session cookie.
- **Budgets** (`BudgetsScreen.jsx`): the first screen, and where **Switch budget** leads (account menu, sign-in screen, both can't-reach screens). Adding an address asks `/api/health` first, and whether the server knows the app's sign-in (2.40.4 or later). `storage.js` keeps only addresses and settings.
- **The public demo** ([public-demo.md](../ops/public-demo.md)): **Open the demo** on the first screen, so nobody needs a budget to look around, Google's reviewers included. It opens `DEMO_ADDRESS` (`address.js`) like any budget, but isn't kept in the list, and `server.js` asks only whether its page answers, since it has no server. In the app the demo's **Get it** is **Leave**, which opens `openenvelopes://budgets`: a store app can't lead to the prices (`wayOut` in `SampleBanner.jsx`). The demo has to be online, and on a version that knows this (2.64.0), before the app goes to Google.
- **Files** (`pageScript.js`, `shareFile.js`): a web view ignores download links to files made in the page, so a script put into the page reads the file and the app opens the phone's share sheet. This needs nothing from the site: any link with `download` works.
- **App lock** (`LockScreen.jsx`): the phone's fingerprint, face or PIN on opening and after a minute away; off until turned on.
- **Can't reach the server**: the app's own screen when the page doesn't load (or a proxy answers 502 to 504), asking `/api/health` every 10 seconds. A site that is already open shows its own.
- The app's id is `ca.openenvelopes.app`. It can't change once it is in a store. Raise `version` and `android.versionCode` in `app.json` for each build given to anyone; Google refuses a `versionCode` it has had before.
- **Google Play**: the signed build, the store page's text and pictures (`store-app/store/`) and the answers to Google's forms are in [google-play.md](../ops/google-play.md).
