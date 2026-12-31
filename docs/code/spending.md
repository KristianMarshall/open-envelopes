# Spending

The page at `/reports/spending` (`Pages/Spending/`): what came in, was spent and was kept over a time range, where it went, and 12 months side by side.

- **What counts** is `getSpendingReport` (`Reports.queries.js`, `GET /api/reports/spending?endDate=`): a total per envelope and month for the 12 months that end with `endDate`'s. Whole months, as on the Dashboard, so a purchase entered ahead or pending counts in its month and an envelope's figure is the Dashboard's activity. Account transfers and accounts' opening and closing balances are left out. Available to Budget's total is the income; every other envelope's, with the sign turned, is spending, so a refund lowers it.
- **The figures** are worked out in the browser by `spendingReport.js` (pure, unit-tested) from those rows and the category lists. The 12 months hold every range, so changing the range, group or envelope fetches nothing (`shouldRevalidate` in `index.js`); another month does.
- **Budgets** are today's (`monthlyBudget`, times the range's months): the app doesn't keep what a budget was before. A hidden or deleted envelope is listed for what was spent from it, without a budget.
- **The address** holds it all (`?endDate=`, `?range=1M|3M|YTD|12M`, `?group=`, `?envelope=`), so Back goes up a step and a view can be linked to. A group or envelope that isn't in those 12 months shows the step above.
- **Colours** (`spendingColours.js`) go by what was spent over the 12 months, not over the range, so a group keeps its colour when the range changes. Past the sixth they are grey, one "Everything else" slice in the donut, and still a line each in the list. They were checked for colour-blind eyes in both modes; check again when changing them.
- **An envelope's transactions** are `Components/EnvelopeTransactions.jsx`, the list of the Dashboard's envelope dialog.
- The sample budget has its own copy of the query (`spending` in `SampleBudget/answers.js`), compared with the server's by the API tests.

Tests: `spendingReport.test.js`, and the tag `@spending`.
