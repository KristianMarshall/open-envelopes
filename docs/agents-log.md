# How agents did

Evidence for choosing a model per kind of work ([AGENTS.md](../AGENTS.md), "Subagents"). After each delegated task the orchestrator adds a row: what the task was, the model, how it went, roughly what it cost, and the pitfall if there was one. Keep it short; patterns go under "What we've learned".

## What we've learned

- **Haiku re-records screenshots well** when the brief gives the exact command, the review script and a clear rule for when to stop (one run so far).

## Log

| Date | Task | Model | Result | Cost | Pitfalls, and what the brief should say next time |
| ---- | ---- | ----- | ------ | ---- | ------------------------------------------------- |
| 2026-12-04 | Re-record the 3 `server-unreachable` screenshots (recorded in a cloud session with other fonts) | Haiku | Good: ran the tagged check, made side-by-side images, judged them fonts only (the orchestrator agreed), re-recorded, reran green, changed only the 3 files | about 134k tokens, 2 minutes, 9 tool calls | None. The brief named the exact command (`--project`, `-g`, offset, workers), the sandbox and Docker settings, and "stop and report" for anything but fonts |
