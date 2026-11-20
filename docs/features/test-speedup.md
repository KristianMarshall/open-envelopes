# Faster end-to-end tests

**Status: phases 1 to 5a shipped** (2026-11-07). Not started: 5b, parallel `interactions` (see "Results" below and `docs/status.md`).

Plan for cutting the Playwright suite's run time (November 2026).

## Where the time goes today

Everything runs on **one worker**, one test after another
(`workers: 1`, `fullyParallel: false` in `tests/playwright.config.js`).

| Projects | Tests | Time (serial) | Writes data? |
| --- | --- | --- | --- |
| `setup` | 2 | 5s | yes (seed, register) |
| `pages` | 13 | 88s | no |
| `screens-*` (3 devices) | 3 × 14 | 117s | no |
| `layout-*` (11 devices) | 11 × 24 | 270s | no |
| `login` | 2 | 14s | passkey counter |
| `interactions` | 43 | 418s | yes, in order |
| **Total** (incl. ~45s starting MySQL, backend, Vite) | 351 | **15.9 min** | |

Measured with a full `yarn test` on 2026-11-07 (all passed, 15 skipped by
design). Read-only projects are about 470s of that, run one at a time although none of
them changes any data. A scoped run (`-g`) doesn't help much: Playwright still
runs every dependency project in full, so even one interactions test waits for
all 14 device projects and `pages` first.

## Phases

Each phase is one commit with the suite green.

### 1. Run the read-only projects in parallel

- `workers: 4` (override with `TEST_WORKERS`, e.g. `TEST_WORKERS=1` on a busy
  machine). `pages`, `screens-*`, `layout-*` and `login` run side by side.
- `pages` gets `fullyParallel: true` (its tests each use their own context).
  `interactions` stays serial (`mode: "serial"` in the spec).
- `interactions` depends on `login` as well as the read-only projects: both sign
  in with the saved passkey, whose signature counter has to keep increasing, and
  the read-only projects must not see interactions' edits (SSE revalidates every
  open page).
- Check for new flakiness under load: screenshot tolerance is 20 pixels, and
  some tests wait on debounces.
- Expected: the read-only phase goes from ~8 minutes to ~2, so a full run
  from ~16 minutes to ~10. Interactions is then most of what's left.

### 2. Run only what a change touches

- Tag every test with the page it covers: `@dashboard`, `@transactions`,
  `@envelope-transfer`, `@net-worth`, `@account-reports`, `@settings`,
  `@login`, `@layout` (navigation, top bar).
- `TEST_TAGS=@transactions yarn test` sets a `grep` on every project except
  `setup`, so dependencies are filtered too (CLI `-g` doesn't filter them).
- `yarn test:quick`: everything except the 8 non-baseline layout devices
  (keeps cover, inner, desktop). For day-to-day work; `yarn test` stays the
  full suite before a push.
- Update AGENTS.md ("End-to-End Tests") with when to use which.

### 3. Trim the layout device matrix (your call)

The 11 layout devices include near-duplicates: `cover`/`cover-tab` (same
480px width), `inner`/`inner-tab` (875/874px), and three desktops at 1920,
1986 and 2560px, which all fall in the same MUI breakpoint (xl). One option is
keeping 7: `phone-360`, `cover`, `tablet`, `inner`, `laptop`, `desktop`,
`desktop-max`, which still covers every MUI breakpoint and the app's own 600,
1050 and 1200px breakpoints. Saves ~100s serial (~25s with 4 workers).
Not needed if phase 1–2 are fast enough.

### 4. Let two checkouts run the suite at once

- `TEST_PORT_OFFSET` shifts the three ports and suffixes the MySQL container
  name, `.auth/` and `.preview-dist/`, so a worktree agent can run its tests
  while another one does (today they queue behind a lock).
- Memory is the limit: about 3 GB is free with the usual apps open, and each
  suite runs 4 Chromiums plus Vite. Agents would use `TEST_WORKERS=2`.

### 5. Interactions

After phase 1, interactions' 7 serial minutes are most of a run. Its 43 tests
average ~10s; the slowest are the two-session tests (14–21s) and the undo/redo
round trips (11–16s).

- **5a. Cut waste (medium).** Profile with traces: count full page loads
  (~2s each on the dev server), replace the 8 `waitForTimeout`s with waits on
  a condition where the reason allows (some are the grid's input debounce,
  which must stay), and drop reloads that only re-check what an API call
  already confirmed. Aim for a third off without losing coverage.
- **5b. Run interactions in parallel (large, needs a spike first).** The
  tests share one database and depend on each other's edits, and SSE pushes
  every change to every open page, so groups can't simply run side by side.
  It would need a database and backend per worker (one MySQL container,
  `envelopebudget_test_<n>`, backends on 13003+n, one setup per worker, and
  the browser's `/api` calls routed to its worker's backend), and each group
  (Transactions, Envelope Transfer, Net Worth, Account Reports) starting from
  the seed. The agent first proves the routing works, including the event
  stream, and reports before building it. Worth it only if 5a leaves
  interactions above ~4 minutes.

## Also: Settings undo/redo tests

Branch `worktree-agent-a787068b97687a43b` (paused 2026-11-02) adds undo and
redo to the Accounts and Vendors grids; its add-row undo test was still
failing. To finish it: rebase onto `dev`, drop the Community skips and
`-community` baselines it added (Community support is gone), give the grids
their own rows (AGENTS.md undo recipe, step 4), fix the add-row test, tag the
new tests `@settings`, and re-record the Settings baselines.

## Effort and expected result

| Phase | Effort | Full run after |
| --- | --- | --- |
| 1. Parallel read-only | small | ~10 min |
| 2. Tags, `test:quick` | small | scoped runs of 1–3 min |
| 3. Trim devices | trivial | ~25s less |
| 4. Port offset | small | agents stop queueing |
| 5a. Interactions waste | medium | ~7–8 min |
| 5b. Parallel interactions | large, spike first | ~4–5 min |
| Settings undo branch | medium | (adds ~1 min of tests) |

## Running the work

- One Sonnet agent for phases 1, 2 and 4 (they all touch
  `playwright.config.js`), a commit per phase.
- One Sonnet agent for the Settings undo branch, in parallel. It touches
  `interactions.spec.js`, so whichever merges second picks up the other's
  tags or tests.
- Their e2e runs are serialized until phase 4 lands.
- I review each diff, merge into `dev`, run the full suite, and log anything
  unrelated in `KNOWN_ISSUES.md`.

## Results (2026-11-07)

Phases 1–5a are merged into `dev`. Full `yarn test` wall time on this machine:

| After | Full suite |
| --- | --- |
| Baseline | 15.9 min (351 tests on 11 layout devices) |
| 1. Parallel read-only | 10.4 min |
| 3. 7 layout devices | 10.0 min |
| 5a. Interactions | ~7 min (417s, 270 tests) |

- `yarn test:quick` saves only ~1.5 min: interactions is most of what's left.
- Tagged runs take 1–4 min: `@dashboard` 52s, `@login` 42s,
  `@account-reports` 82s, `@envelope-transfer` 96s, `@settings` ~100s,
  `@layout` 148s, `@transactions` 238s, `@net-worth` 243s.
- `yarn test:preview` takes 143s for the whole suite: a full page load is about
  4.4s on the Vite dev server and much faster from the production build, and
  interactions does about 75 of them (about 300 of its 420s).
- 5a found little to cut: the 8 `waitForTimeout`s are all needed (6 grid input
  debounces, 2 that reset Chromium's double-click counter on the chart legend).
  Loading the two-session tests' pages side by side saved ~15s.
- The only flaky test under parallel load was the density test in
  `pages.spec.js` (seven page loads); it now has `test.slow()`.

### 5b spike: parallel interactions

A throwaway prototype showed it works without app changes: a small Node proxy
on the frontend port sends `/api` to one backend per worker (picked by an
`x-eb-worker` header the browser context sets) and everything else to one Vite
server. The event stream works through it once the proxy flushes the headers;
sessions stay separate per backend; each extra backend is about 70 MB.

Design: `support/router.cjs` as a third web server, N backends on their own
databases, a setup (seed, user, `.auth/worker-n/`) per worker, and
interactions split into groups that each start from the seed (Transactions,
Envelope Transfer, Net Worth, Account Reports), serial inside a group.

Effort about 2–3 days, mostly untangling order dependencies between tests.
Gain: interactions ~420s → ~200s, a full run ~7 → ~5 min. Not started; your
call.

Other options for the remaining time:
- Run interactions against the production build day to day and the dev
  server before a push (loses React/MUI dev warnings in the quick loop).
- Share one page across the serial interactions tests (fewer full loads, but
  tests would leak state into each other more easily).
