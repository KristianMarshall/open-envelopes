# Charts from the Transactions grid

**Status: shipped** (v2.22). The one thing left, the charts panel being cramped on the inner screen, is on the board (`docs/status.md`, Next); "Left to do" has the rest.

Goal: chart what the Transactions grid shows (spending by envelope, by
month, by vendor) with Data Grid Premium's charts integration, both from a
Chart button in the grid's toolbar and when the assistant is asked for one.

## What already exists

Of the three pieces discussed (2026-11-22), two are built (assistant phase 7,
AGENTS.md "Budget assistant"):

- **The assistant sets a grid's view:** `set_grid_view` filters, sorts,
  groups, aggregates and pivots Transactions, Envelope Transfer and the Net
  Worth entries through the grid's own `processPrompt()`. It leaves out the
  `chart` part of MUI's `PromptResponse`, which is this plan.
- **Charts in the chat:** `show_chart` draws a bar, line or pie chart in the
  reply from numbers the assistant already has (`ChartPartRenderer.jsx`).
- **Markdown in replies:** MUI X Chat renders the assistant's text as
  markdown (headings, lists, bold, tables, code) while it streams.

## Agreed (2026-11-22)

1. **Transactions first.** Envelope Transfer, the Net Worth entries and
   Portfolio's activity can follow once it works there.
2. **A Chart button for you, too.** It opens MUI's charts panel
   (`GridChartsPanel`, in the grid's side panel like Columns and Filters):
   chart type (bar, column, line, area, pie), what goes on each axis and
   the colours. The assistant fills the same panel, so its chart can be
   adjusted by hand.
3. **The chart shows above the grid,** in a strip with a close button; the
   grid gets shorter while it's open (its `autoPageSize` shows fewer rows).
   It follows the grid's filters, grouping and aggregation as they change.
4. **Phones: charts in the chat.** List view has no panels, so below 600px
   there is no Chart button, and `set_grid_view` refuses a chart with a
   message telling the model to use `show_chart` instead.

## How it fits together

- **Grid:** `chartsIntegration`, `slots.chartsPanel: GridChartsPanel`, and
  the page wrapped in `GridChartsIntegrationContextProvider`, with a
  `GridChartsRendererProxy` (renderer `ChartsRenderer` from
  `@mui/x-charts-premium`, through `#mui-x/charts`) in the strip above the
  grid. `initialState.chartsIntegration` starts with no chart, so nothing
  changes until one is asked for.
- **Formatting:** the proxy's `onRender` gives amounts the app's currency
  formatter and dates the short month label, which the panel can't set.
- **Assistant:** `set_grid_view` gains an optional `chart`
  (`{ type, dimensions, values }`, by column field like the rest of the
  tool). `gridView.js` puts `dimensions` and `values` in the
  `PromptResponse`, whose `processPrompt()` already hands them to the active
  chart (`updateChartDimensionsData`/`updateChartValuesData`); the type goes
  through `apiRef.current.setChartType`. The tool's description says when to
  use it rather than `show_chart`: the data is the Transactions grid and the
  screen is wider than a phone.
- **Not saved:** like the rest of the grid view, a chart is gone after a
  reload (saving layouts per device is a separate idea on the board).

## Spike (half a day): questions to answer first

1. Does the integration work with `StripedDataGrid` as it is (its
   `pagination`, `autoPageSize`, height `calc(100dvh - 104px)`, our own
   toolbar), and does the panel open from our toolbar button?
2. **By month.** "Spending per month" groups by month, and Transactions has
   only a date column. Is a hidden, groupable `month` column (a
   `valueGetter` giving `2026-11`) enough, and does the chart order the
   months?
3. **Signs.** Spending is negative in the grid, so a chart of it draws bars
   below zero. Is the chart's own option enough, or does it need a hidden
   "Spent" column (the amount with its sign flipped, outflows only)?
4. How many groups before a bar or pie chart is unreadable (vendors), and
   does the panel limit it?
5. Does `processPrompt()` with a `chart` open the strip when no chart is
   active yet, or does the page have to open it first?

The spike's findings go in this file; if one of them doesn't fit (for
example the integration needs a layout the page can't take), stop and ask.

### Findings (2026-11-22)

Tried on Transactions with MUI X 9.17.0 through a throwaway e2e test (seed
data, 1986×1127) that drove the grid's API and recorded screenshots. Nothing
calls for a change of plan.

1. **It works with `StripedDataGrid`.** `chartsIntegration`,
   `slots.chartsPanel: GridChartsPanel` and the provider need nothing else
   from the grid; pagination, `autoPageSize` and our toolbar are unaffected.
   MUI's `ChartsPanelTrigger` renders our `ToolbarButton` (like
   `FilterPanelTrigger`) and opens the panel in the grid's side panel, where
   Columns and Filters open. Three things to know:
   - The panel lists no chart types unless it gets them:
     `slotProps.chartsPanel.schema` = `configurationOptions` from
     `@mui/x-charts-premium` (column, bar, line, area, pie).
   - The `GridChartsRendererProxy` must stay mounted while no chart is shown:
     it registers the chart (`main`), and the grid only takes chart calls
     once one is registered. It renders nothing while the chart has no type.
   - The strip: `StripedDataGrid`'s box is a fixed `calc(100dvh - 100px)`,
     so it needs an optional `height` that the page sets to that minus the
     chart's height (the chart's own setting, 350px by default) while the
     strip is open. A small prop, no new layout.
2. **By month: a hidden `month` column works,** with two catches.
   - Every column is chartable by default (MUI makes string, number, date
     and single-select columns chartable, yes/no columns not), so the hidden
     Month and Spent columns need no flag.
   - Groups come in the order their rows do (newest first), and sorting by
     `month` doesn't reorder them; sorting the grouping column
     (`__row_group_by_columns_group__`) does. `set_grid_view` will turn a
     sort on a grouped column into that; by hand, the grouping column's
     header sorts.
   - A chart with one category column and **no row grouping draws one point
     per transaction.** MUI groups the rows by the chart's categories only
     when the grid is already grouped or there are two categories. So by
     hand: group by Envelope (column menu), then pick the chart; changing
     the category in the panel then regroups, and a series added to a
     grouped grid gets a sum. The assistant sends grouping and aggregation
     with the chart.
3. **Signs: a hidden Spent column is needed.** The only chart option is
   reversing the value axis, which flips the bars but keeps negative tick
   labels. `spent` is the amount with its sign flipped for money going out
   and **0** (not empty) for money coming in: the integration drops empty
   values from a series, so empty ones would shift the bars against their
   labels.
4. **No limit on categories.** Neither the panel nor the renderer caps
   them (a pie takes one category column; MUI's own assistant caps a pivot
   chart at 1,000 points). The seed has 7 envelopes and 5 vendors, too few
   to judge; the tool description tells the model to filter to the ones
   that matter when there are more than about 15. Horizontal bars cut
   names to 4 letters at the default axis width, so the renderer widens it.
   - **Rows with no vendor** are left ungrouped by MUI (its rule for an
     empty grouping value), and the chart then misaligns names and bars.
     The vendor column's `groupingValueGetter` puts them in one group (the
     chart says "No vendor"; the grid's group label stays blank).
5. **`processPrompt()` sets the chart's categories and series but no chart
   type,** so nothing is drawn: after it, `set_grid_view` calls
   `setChartType`, which opens the strip. It doesn't need the strip open
   first, only the registered chart.

Also: the grid hands the chart raw values, IDs for envelopes, accounts and
vendors and Luxon dates (which fail `ChartsRenderer`'s prop types, a
`console.error`). A small renderer wraps `ChartsRenderer` to give it names
from the page loader's maps, ISO dates, "Dec 2022" months and currency
values.

Found while building it (phase 4): the grid writes the charts context on
every column update, even with no chart. A page component that reads the
context re-renders with new `columns`, which update it again, a loop that
made each edit on Transactions about six times slower. Only the chart strip
reads it; the page keeps "a chart type is chosen" in its own state. The
same applies to any other grid that gets charts.

## Phases

| # | What | Agent | Effort |
| - | ---- | ----- | ------ |
| 1 | Spike (above), findings in this plan | Opus | 0.5 day |
| 2 | Chart button, panel and strip on Transactions, month and spent columns if the spike calls for them, formatting | Opus (same agent) | 1 day |
| 3 | `chart` in `set_grid_view` and `gridView.js` (unit tests), the phone refusal, tool description, a mock phrase ("chart spending by envelope") | Opus (same agent) | 0.5 day |
| 4 | E2e: the button and panel, the assistant's chart, the phone refusal; screenshots on desktop and inner; AGENTS.md | agent writes, orchestrator runs | 0.5 day |

About 2.5 days.

**Out of scope:** the other grids, saving charts, exporting a chart as an
image, and charts on phones.

## Left to do (feedback, 2026-11-22)

1. **Done:** **The grid gets crushed** while the chart is open: give the grid a
   minimum height (a few rows plus its toolbar and footer) and let the page
   scroll, rather than squeezing it under the chart.
2. **Done:** **One "reset view" button** that clears filters, grouping, sorting,
   aggregation, pivoting and the chart at once: the grid (and the assistant)
   can pile up a lot, and undoing it a piece at a time is tedious.
3. **Done (cause: a native `<button>` with no colour, fixed in `MainTheme.js`):** **Dark mode: the charts panel's headings are black** (e.g. under
   Fields). Find which MUI piece doesn't take the theme's text colour.
4. **Duplicate column done; panel width not done (needs a look in a browser):** Polish seen earlier: a duplicate Envelope column when grouped by
   envelope, and the panel is cramped on the inner screen.
