# Charts from the Transactions grid

**Status: planning** (2026-11-22). Starts with a half-day spike; the rest
waits on what it finds.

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
