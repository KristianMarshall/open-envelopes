# How agents did

Evidence for choosing a model per kind of work ([AGENTS.md](../AGENTS.md), "Subagents"). After each delegated task the orchestrator adds a row: what the task was, the model, how it went, roughly what it cost, and the pitfall if there was one. Keep it short; patterns go under "What we've learned".

## What we've learned

- **Haiku re-records screenshots well** when the brief gives the exact command, the review script and a clear rule for when to stop (two runs so far).
- **Haiku sorts many diffs reliably** (102 images in under 4 minutes): it put intended content changes in "something else" and stopped, as told. Name the expected change in the brief ("the top bar gained an eye button") so it has a group for it, and expect it to flag other intended changes: the orchestrator then decides from one or two images.

## Log

| Date | Task | Model | Result | Cost | Pitfalls, and what the brief should say next time |
| ---- | ---- | ----- | ------ | ---- | ------------------------------------------------- |
| 2026-12-04 | Re-record the 3 `server-unreachable` screenshots (recorded in a cloud session with other fonts) | Haiku | Good: ran the tagged check, made side-by-side images, judged them fonts only (the orchestrator agreed), re-recorded, reran green, changed only the 3 files | about 134k tokens, 2 minutes, 9 tool calls | None. The brief named the exact command (`--project`, `-g`, offset, workers), the sandbox and Docker settings, and "stop and report" for anything but fonts |
| 2026-12-04 | Sort 102 failing screenshots after privacy mode (from a cloud session) and re-record if nothing unexpected | Haiku | Good: 98 "eye button only", 4 "something else" (Settings > Display's new Hide amounts switch, intended); it stopped without re-recording as told; the orchestrator checked one of each and re-recorded | about 143k tokens, 4 minutes, 104 tool calls | Its report gave one path with a "…" instead of the full path. Ask for full paths for every image it flags |
| 2026-12-04 | Write the getting-started guided tour plan (driver.js): stops per step and screen, code shape, tests, phases, open questions | Opus | Good: a 4,500-word plan that fits the code, with what the request did not fit (dialogs under the overlay, the phone drawer trapping focus, install has nothing to point at) found up front; 4 open questions, 3 taken as recommended | about 247k tokens, 5 minutes, 37 tool calls | None. Briefing it with the files to read, the decisions made and "plan only, you build it later" worked; answers go back to the same agent |
| 2026-12-04 | Tour phase 1: driver.js, the tour engine, theming, the phone menu, the accounts tour end to end, with e2e | Opus | Good: small engine module, stops as data, unit and e2e tests; found two driver.js problems (advance-on-click loops with Next; the tests' fixed clock freezes its animation) and worked around them in commented code; fixed an unintended 8px gap instead of re-recording | about 360k tokens in total with the plan, 18 minutes, 71 tool calls | Tests that freeze `Date.now()` stop driver.js's animation: tour tests need reduced motion. Agents should check screenshots they cause on purpose vs by accident, as this one did |
