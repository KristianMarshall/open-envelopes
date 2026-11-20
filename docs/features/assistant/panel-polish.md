# Assistant panel polish and the drawer beside the page

**Status: shipped** (2.18.x).

Follow-up to the QA of 2026-11-15 (`docs/archive/qa/qa-dev-2026-11-15.md`). Two parts,
done by two agents in their own worktrees, then merged, checked in the
browser and tested once with the full e2e suite.

## Part A: the panel (agent A)

1. **Approve, then "still waiting".** The system prompt says "Every change
   waits for the user to Approve or Deny it", and the model reads that as
   still true after the result arrived. Add to `approvalRule` in
   `eb-backend/Assistant/systemPrompt.js`: a change's tool result means the
   user approved it and it is done; say it was done, never ask to approve it
   again. A denied call comes back as a denial, not a result.
2. **Reasoning in one section per message.** Today every reasoning part is
   its own `<details>` row (eight in one reply). Instead, a message's
   reasoning parts become one section, placed where the first one was: a
   single line with the latest reasoning's title (`reasoningTitle`; while
   streaming it follows the newest one). Clicking it lists every reasoning
   step by its title, each still its own `<details>` that opens to its text.
   Tool cards and text stay where they are. Done in `toMuiMessages.js` (the
   reasoning parts become one `data-reasoning` part holding the texts, unit
   tested) and `ReasoningPartRenderer.jsx`.
3. **Header usage on one line.** "1,234 in · 321 out · ≈ $0.03" ellipsised
   on one line, the full text in a tooltip.
4. **Tool card after a live run.** The result JSON stays open after a call
   finishes; it should be collapsed, as it is on a saved chat
   (`messageContent.partProps.tool.defaultExpanded`).
5. **Approval card title.** It repeats the label and is cut off; show it
   once and let it wrap.
6. **Suggestion chip.** After a click, focus the composer, so Enter sends.
7. **Minimum width.** At the minimum (320px) the header (title, New chat, 4
   icons) needs 371px and the drawer scrolls sideways. Give the content box
   `minWidth: 0`, make New chat an icon button with a tooltip, and set
   `MIN_ASSISTANT_DRAWER_WIDTH` to what the header really needs. The drawer
   must never scroll sideways (code blocks in a reply scroll inside
   themselves, as they do now).

## Part B: the page beside the drawer (agent B)

**Why the Dashboard's table shrinks too early.** The Accounts panel (the
right sidebar, a persistent drawer) keeps its 300px slot in the layout, but
its paper is fixed to the window's right edge, under the assistant's paper.
So the page loses 300px to a panel nobody can see.

**Design: pages size themselves by the width the assistant leaves them.**
The page's breakpoints use the window's width minus the assistant drawer's
width. With the assistant closed that is the window's width, so nothing
changes (every screenshot and layout baseline stays as it is). With it open,
widening the drawer moves the Accounts panel above the table below 1050px
and switches grids to list view below 600px, exactly as narrowing the
window does today. Grids already stay mounted across that switch.

1. **Drawer width store.** `Assistant/assistantDrawerWidth.js` gets a tiny
   store of the drawer's rendered width (0 when closed or on a phone), read
   with `useSyncExternalStore`, so a drag doesn't re-render `MainLayout`.
   `AssistantPanel` publishes it (one line; agent A also edits that file).
2. **`usePageMediaQuery(theme => theme.breakpoints.down("sm"))`** in
   `Hooks/`: the same query with the drawer's width added to its px value,
   passed to `useMediaQuery` (no resize listener of our own). Use it in place
   of `useMediaQuery` where a page or its grid decides its layout:
   `useListView`, `StripedDataGrid`, `ToolbarActionButton`, `RightSidebar`,
   `RightSidebarLayout`, `NetWorth`, `AccountReports`, `BudgetSettings`,
   `gridBulkEdit`. Not in the app's chrome (top bar, left sidebar,
   `MainLayout`, the assistant itself) or full-screen dialogs.
3. **Accounts panel beside the assistant.** Its paper's `right` is the
   drawer's width, so it sits left of the assistant instead of under it.
4. Responsive `sx` values (`{ xs, sm }`) are CSS media queries and stay on
   the window's width; change one only if it breaks a layout in the check.

Not covered: the edit dialogs on list view stay full screen (over the
assistant too), as on a phone.

## Checks

- Agents: `yarn lint` and `yarn test` in the packages they touch; no e2e
  (it runs out of memory on this machine with agents running).
- After merging: in the browser, the Dashboard with the drawer at several
  widths (Accounts beside it, the table only shrinking when it has to, list
  view when the drawer is wide), the drawer at its minimum, an Approve on the
  dev site.
- Last: one full `yarn test` in `tests` (`TEST_WORKERS=2`), then the patch
  bump and the push.
