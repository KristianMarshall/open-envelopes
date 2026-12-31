# The public demo

**Status: built, not online yet.** <https://demo.openenvelopes.ca> is the app showing only its [sample budget](../code/sample-budget.md): a visitor lands on the Dashboard, a tour offers to show them around, and they can change anything. Everything happens in their browser. There is no server behind it, no signing in, nothing is saved, and a reload starts it fresh.

It is the frontend's image built with `VITE_DEMO=1` (`docker-compose-demo.yml`), so it is always the real app and costs one small container that hands out files.

**Where it is used** (Kristian, 2026-12-31): it goes online for the Android app's testers and Google's reviewers, who open it from the app ([Google Play](google-play.md)). The website doesn't link to it: once hosting is open, a free month is meant to be the way to try the app.

## Put it online

Once. It needs no SWAG config, DNS record or port: the ones for the [households](hosting-households.md) already send `demo.openenvelopes.ca` to a stack called `budget-demo`. SWAG doesn't restart, and no other site is touched.

1. Portainer > Stacks > **Add stack** > **Repository**, named exactly `budget-demo`.
2. The app's repository, reference `refs/heads/release`, compose path `docker-compose-demo.yml`.
3. One environment variable: `VITE_MUI_LICENSE_KEY`, the same as in `households/server.env`. Without it the tables show a watermark.
4. **Deploy the stack.** The first build takes several minutes.
5. Open <https://demo.openenvelopes.ca> on your phone over mobile data.

The store app's **Open the demo** opens this address, so it has to stay online while the app is in a store or being reviewed.

## Update it

It stays on the version it was built from. After a release, open the stack in Portainer and choose **Pull and redeploy**. The households' **Update all** leaves it alone, and the down alert doesn't watch it.

## What differs from the app

- `isDemo` (`eb-frontend/src/SampleBudget/sampleMode.js`) keeps it in the sample budget, whatever the browser has stored.
- The chip in the top bar says **Demo**, and **Get it** opens the website's Pricing page in a new tab, in place of Leave. Inside the store app it is **Leave**, which goes back to the app's list of budgets: the store app can't lead to the prices.
- The look around starts by itself on a visitor's first time, once per browser. Its end points at Get it, and it shows a picture of the assistant, which the demo doesn't have.
- The account menu has no passkeys or Logout.
- It can't be installed and has no service worker, so a new version shows on the next load.
- `nginx.demo.conf` answers 404 for the server's addresses, sends the sign-in pages to the Dashboard, compresses the files, and asks search engines not to list it.

`demo` can't be a household's name (`scripts/households.mjs`).

## Try it on a computer

```bash
cd eb-frontend
VITE_DEMO=1 yarn dev
```
