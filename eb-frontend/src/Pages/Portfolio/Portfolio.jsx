// The Portfolio page: the investment accounts' totals, value over time and
// allocation, then the holdings and the activity log in tabs. The loader's
// snapshot is built from saved prices, so the page shows at once; prices are
// fetched after it opens (`usePriceRefresh`). The account to show is the
// `?account=` search parameter, as the Accounts panel links to it, and the
// tab is `?tab=activity`, which the assistant's open_page opens. A note
// points out each split Yahoo lists that an account has no Split for, with
// an Add split that fills one in on the Activity tab. `?holding=<securityID>`
// shows one holding instead of the charts and tabs (`HoldingView.jsx`): its
// figures, its chart and its activities. The value chart is by account or by
// holding, with what the portfolio gained over its time range above it; each holding's history is fetched only when shown
// (`useHoldingHistory`).
import { useEffect, useState } from "react";
import {
  Link,
  useLoaderData,
  useRevalidator,
  useSearchParams,
} from "react-router";
import {
  Alert,
  Box,
  Button,
  IconButton,
  MenuItem,
  Stack,
  Tab,
  Tabs,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import {
  AccountBalance,
  PieChartOutlined,
  Refresh,
  Settings,
  ShowChart,
  StackedLineChart,
} from "@mui/icons-material";
import { DateTime } from "luxon";
import usePageMediaQuery from "../../Hooks/usePageMediaQuery";
import useSavedSetting from "../../SavedLayouts/useSavedSetting";
import { routes } from "../../Routes/routes";
import { shortDate } from "../../utils/common";
import ActivityGrid from "./ActivityGrid";
import {
  CASH_COLOUR,
  DEFAULT_RANGE,
  OTHER_COLOUR,
  VALUE_RANGES,
  accountColour,
  holdingColour,
  inRange,
  rangePhrase,
} from "./chartOptions";
import { HoldingChartSection, HoldingStats, HoldingTitle } from "./HoldingView";
import HoldingsGrid from "./HoldingsGrid";
import {
  AllocationChart,
  RangeButtons,
  ValueChart,
} from "./PortfolioCharts";
import PeriodRow from "./PeriodRow";
import PortfolioStats, { RangeGain } from "./PortfolioStats";
import {
  allocationSlices,
  holdingRowsOf,
  holdingSearch,
  holdingSeries,
  holdingSummary,
  incompleteReasons,
  rangeGain,
  splitHintText,
  splitRowOf,
  sumOrNull,
} from "./portfolioData";
import SoldHoldings from "./SoldHoldings";
import useHoldingHistory from "./useHoldingHistory";
import usePriceRefresh from "./usePriceRefresh";

const ACCOUNT_SETTINGS = `/${routes.settings}/accounts`;
// Saved prices older than this many days (before the page's date) are stale
const STALE_DAYS = 3;

export default function Portfolio() {
  const snapshot = useLoaderData();
  const {
    accounts,
    securities,
    activities,
    holdings,
    soldHoldings,
    history,
    date,
    pricesAt,
    splitHints,
  } = snapshot;
  const { revalidate } = useRevalidator();
  // A Split to start adding from the split note's Add split, until the
  // activity grid has shown it
  const [newSplit, setNewSplit] = useState(null);
  const [params, setParams] = useSearchParams();
  const isWide = usePageMediaQuery("up", "md");
  const isSmall = usePageMediaQuery("down", "sm");
  const tab = params.get("tab") === "activity" ? "activity" : "holdings";
  const [savedRange, setRange] = useSavedSetting(
    "portfolioChart",
    "range",
    DEFAULT_RANGE,
  );
  // A range saved by an older version may no longer be offered
  const range = VALUE_RANGES.includes(savedRange)
    ? savedRange
    : DEFAULT_RANGE;
  // The day the charts' time range ends on, null for today
  const [chartEnd, setChartEnd] = useState(null);
  // All runs up to today, whatever period was shown before
  const valueEnd = range === "All" ? date : (chartEnd ?? date);
  // The value chart: stacked areas (the total) or a line per account
  const [stacked, setStacked] = useSavedSetting(
    "portfolioChart",
    "stacked",
    true,
  );
  // The value chart's series: the accounts, or the holdings and cash
  const [byHolding, setByHolding] = useSavedSetting(
    "portfolioChart",
    "byHolding",
    false,
  );

  const hasSecurities = activities.some((row) => row.securityID);
  const { refreshing, failed, error, refresh } = usePriceRefresh(
    date,
    hasSecurities,
  );

  // The account shown: the search parameter's, if it is an account
  const requested = Number(params.get("account"));
  const accountID = accounts.some(
    (account) => account.portfolioAccountID === requested,
  )
    ? requested
    : null;
  const inView = (row) => !accountID || row.portfolioAccountID === accountID;
  const shownAccounts = accounts.filter(inView);
  const shownActivities = activities.filter(inView);
  const holdingRows = holdingRowsOf(shownAccounts, holdings.filter(inView));
  const shownSold = soldHoldings.filter(inView);

  // The holding whose view is open: the search parameter's, if it is a
  // saved security; its figures over the accounts in view (null when none
  // holds or sold it)
  const holdingID = Number(params.get("holding"));
  const holding = securities.find(
    (security) => security.securityID === holdingID,
  );
  const ofHolding = (row) => row.securityID === holdingID;
  const summary =
    holding &&
    holdingSummary(
      holdingRows.filter(ofHolding),
      shownSold.filter(ofHolding),
    );
  const { history: holdingHistory, error: holdingHistoryError } =
    useHoldingHistory(
      Boolean(summary) || byHolding,
      date,
      accountID,
      snapshot,
    );
  // A holding's view starts at the top of the page, as a page would
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [holdingID]);

  const totals = {
    value: sumOrNull(shownAccounts, "value"),
    today: sumOrNull(shownAccounts, "today"),
    totalGain: sumOrNull(shownAccounts, "totalGain"),
    realizedThisYear: sumOrNull(shownAccounts, "realizedThisYear"),
    dividendsThisYear: sumOrNull(shownAccounts, "dividendsThisYear"),
  };
  const reasons = incompleteReasons(holdingRows, shownActivities, date);
  const isIncomplete = totals.value == null;
  const isStale =
    pricesAt &&
    pricesAt < DateTime.fromISO(date).minus({ days: STALE_DAYS }).toISODate();

  // The value chart: a series per account, or per holding plus cash
  const byHoldingChart =
    byHolding && holdingHistory && holdingSeries(holdingHistory, holdingRows);
  const chart = byHolding
    ? byHoldingChart && {
        series: byHoldingChart.series.map((item) => ({
          ...item,
          colour:
            item.rank != null
              ? holdingColour(item.rank)
              : item.key === "cash"
                ? CASH_COLOUR
                : OTHER_COLOUR,
        })),
        history: byHoldingChart.rows,
      }
    : {
        series: shownAccounts.map((account) => ({
          key: `account${account.portfolioAccountID}`,
          label: account.portfolioAccountName,
          colour: accountColour(account.portfolioAccountID),
        })),
        history,
      };
  const shownHistory = chart ? inRange(chart.history, range, valueEnd) : [];
  const hasHistory = shownHistory.some((point) =>
    chart.series.some((item) => point[item.key] != null),
  );
  const gained =
    chart &&
    rangeGain(
      shownHistory,
      chart.series.map((item) => item.key),
      shownActivities,
    );
  const gainedPhrase =
    gained?.isWhole && valueEnd === date
      ? "since you started"
      : rangePhrase(range, shownHistory[0]?.date, valueEnd, date);
  const slices = isIncomplete ? null : allocationSlices(holdingRows);

  const openHolding = (securityID) =>
    setParams(holdingSearch(params, securityID), { preventScrollReset: true });

  const changeAccount = (event) => {
    const next = new URLSearchParams(params);
    if (event.target.value === "all") next.delete("account");
    else next.set("account", event.target.value);
    setParams(next, { replace: true, preventScrollReset: true });
  };

  const changeTab = (_event, value) => {
    const next = new URLSearchParams(params);
    next.delete("holding");
    if (value === "activity") next.set("tab", value);
    else next.delete("tab");
    setParams(next, { replace: true, preventScrollReset: true });
  };

  // The split note's Add split: the Activity tab, with the Split filled in
  const addSplit = (hint) => {
    setNewSplit(splitRowOf(hint));
    changeTab(null, "activity");
  };
  const accountName = (id) =>
    accounts.find((account) => account.portfolioAccountID === id)
      ?.portfolioAccountName;

  // After an activity was saved or deleted: update the figures, and fetch the
  // prices of a security that has none yet
  const activityChanged = (row) => {
    revalidate();
    if (row?.securityID) refresh();
  };

  if (accounts.length === 0)
    return (
      <Alert
        severity="info"
        action={
          <Button component={Link} nativeButton={false} to={ACCOUNT_SETTINGS}>
            Open Settings
          </Button>
        }
      >
        Add an investment account to start tracking your portfolio.
      </Alert>
    );

  return (
    <Stack sx={{ gap: 2, maxWidth: 1500, minWidth: 0 }}>
      {holding && (
        <HoldingTitle
          symbol={holding.securitySymbol}
          name={holding.securityName}
        />
      )}
      {/* Figures, then the account filter and the prices' actions */}
      <Box
        sx={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 2,
        }}
      >
        <Box
          data-tour="portfolio-figures"
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(5, auto)" },
            columnGap: { xs: 2, sm: 4 },
            rowGap: 1,
            mr: { sm: "auto" },
            width: { xs: "100%", sm: "auto" },
          }}
        >
          {holding ? (
            summary && <HoldingStats summary={summary} />
          ) : (
            <PortfolioStats totals={totals} />
          )}
        </Box>
        <Stack
          direction="row"
          sx={{
            alignItems: "center",
            gap: 0.5,
            width: { xs: "100%", sm: "auto" },
          }}
        >
          <TextField
            select
            size="small"
            label="Account"
            value={accountID ?? "all"}
            onChange={changeAccount}
            sx={{ minWidth: 145, flex: { xs: 1, sm: "none" } }}
          >
            <MenuItem value="all">All accounts</MenuItem>
            {accounts.map((account) => (
              <MenuItem
                key={account.portfolioAccountID}
                value={account.portfolioAccountID}
              >
                {account.portfolioAccountName}
              </MenuItem>
            ))}
          </TextField>
          <Tooltip
            title={
              pricesAt
                ? `Prices as of ${shortDate(pricesAt)}. Refresh`
                : "No prices saved yet. Refresh"
            }
          >
            <span>
              <IconButton
                aria-label="Refresh prices"
                loading={refreshing}
                disabled={!hasSecurities}
                onClick={() => refresh(true)}
              >
                <Refresh />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title="Investment accounts">
            <IconButton
              component={Link}
              nativeButton={false}
              to={ACCOUNT_SETTINGS}
              aria-label="Investment accounts"
            >
              <Settings />
            </IconButton>
          </Tooltip>
        </Stack>
      </Box>

      {(error || failed.length > 0) && (
        <Alert severity="warning">
          {error
            ? "Price refresh failed."
            : `Could not fetch prices for ${failed.join(", ")}.`}{" "}
          Showing the saved prices.
        </Alert>
      )}
      {isStale && (
        <Alert severity="warning">
          The saved prices are from {shortDate(pricesAt)}. Refresh prices to try
          again.
        </Alert>
      )}
      {isIncomplete && (
        <Alert severity="info">
          Some figures are incomplete
          {reasons.length > 0 && `: ${reasons.join(" and ")}`}.
        </Alert>
      )}
      {/* Splits Yahoo lists that an account in view has no Split for */}
      {splitHints.filter(inView).map((hint) => (
        <Alert
          key={`${hint.portfolioAccountID}:${hint.securityID}:${hint.splitDate}`}
          severity="warning"
          action={
            <Button color="inherit" size="small" onClick={() => addSplit(hint)}>
              Add split
            </Button>
          }
        >
          {splitHintText(hint, accountName(hint.portfolioAccountID))}
        </Alert>
      ))}

      {holding && !summary && (
        <Alert severity="info">
          {accountID
            ? `${accountName(accountID)} doesn't hold ${holding.securitySymbol}.`
            : `No account holds ${holding.securitySymbol}.`}
        </Alert>
      )}
      {summary && (
        <>
          <HoldingChartSection
            summary={summary}
            history={holdingHistory}
            error={holdingHistoryError}
            range={range}
            onRangeChange={setRange}
            chartEnd={chartEnd}
            onEndChange={setChartEnd}
            date={date}
            snapshot={snapshot}
            activities={shownActivities}
            accountName={accountName}
          />
          <Box sx={{ minWidth: 0 }}>
            <Typography
              variant="subtitle1"
              component="h3"
              sx={{ fontWeight: "bold", mb: 1 }}
            >
              Activity
            </Typography>
            <ActivityGrid
              activities={activities}
              accounts={accounts}
              securities={securities}
              accountID={accountID}
              securityID={holdingID}
              onChange={activityChanged}
            />
          </Box>
        </>
      )}
      {!holding && (
        <>
          {/* Value over time beside the allocation (stacked on narrow pages) */}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: isWide
                ? "minmax(0, 2fr) minmax(0, 1fr)"
                : "1fr",
              gap: 3,
              alignItems: "start",
            }}
          >
            <Box data-tour="portfolio-chart" sx={{ minWidth: 0 }}>
              <Stack
                direction="row"
                sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}
              >
                <Typography
                  variant="subtitle1"
                  sx={{ fontWeight: "bold", mr: "auto" }}
                >
                  Value
                </Typography>
                <ToggleButtonGroup
                  size="small"
                  exclusive
                  value={byHolding}
                  onChange={(_event, value) =>
                    value !== null && setByHolding(value)
                  }
                  aria-label="Chart series"
                >
                  <Tooltip title="By account">
                    <ToggleButton value={false} aria-label="By account">
                      <AccountBalance fontSize="small" />
                    </ToggleButton>
                  </Tooltip>
                  <Tooltip title="By holding">
                    <ToggleButton value aria-label="By holding">
                      <PieChartOutlined fontSize="small" />
                    </ToggleButton>
                  </Tooltip>
                </ToggleButtonGroup>
                <ToggleButtonGroup
                  size="small"
                  exclusive
                  value={stacked}
                  onChange={(_event, value) =>
                    value !== null && setStacked(value)
                  }
                  aria-label="Chart style"
                >
                  <Tooltip title="Stacked (the total)">
                    <ToggleButton value aria-label="Stacked">
                      <StackedLineChart fontSize="small" />
                    </ToggleButton>
                  </Tooltip>
                  <Tooltip
                    title={byHolding ? "A line per holding" : "A line per account"}
                  >
                    <ToggleButton value={false} aria-label="Lines">
                      <ShowChart fontSize="small" />
                    </ToggleButton>
                  </Tooltip>
                </ToggleButtonGroup>
                <RangeButtons
                  ranges={VALUE_RANGES}
                  range={range}
                  onChange={setRange}
                />
              </Stack>
              <PeriodRow
                range={range}
                end={valueEnd}
                today={date}
                onEndChange={setChartEnd}
                minDate={history[0]?.date}
              >
                {gained && <RangeGain gained={gained} phrase={gainedPhrase} />}
              </PeriodRow>
              {byHolding && holdingHistoryError ? (
                <Alert severity="error" sx={{ mt: 1 }}>
                  The holdings' history couldn't be loaded:{" "}
                  {holdingHistoryError.message}
                </Alert>
              ) : !chart ? (
                // The holdings' history is on its way
                <Box sx={{ height: isSmall ? 220 : 300 }} />
              ) : hasHistory ? (
                <ValueChart
                  series={chart.series}
                  history={shownHistory}
                  height={isSmall ? 220 : 300}
                  stacked={stacked}
                  onOpenHolding={openHolding}
                />
              ) : (
                <Typography
                  variant="body2"
                  sx={{ color: "text.secondary", mt: 2 }}
                >
                  No complete values in this range.
                </Typography>
              )}
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: "bold", mb: 1 }}>
                Allocation
              </Typography>
              {slices?.length > 0 ? (
                <AllocationChart
                  slices={slices}
                  size={isSmall ? 160 : 200}
                  onOpenHolding={openHolding}
                />
              ) : (
                <Typography variant="body2" sx={{ color: "text.secondary" }}>
                  {isIncomplete
                    ? "Shown once every value is known."
                    : "Nothing invested yet."}
                </Typography>
              )}
            </Box>
          </Box>

          <Box data-tour="portfolio-details" sx={{ minWidth: 0 }}>
            <Tabs
              value={tab}
              onChange={changeTab}
              aria-label="Portfolio details"
              sx={{ mb: 1 }}
            >
              <Tab
                value="holdings"
                label={`Holdings (${
                  holdingRows.filter((row) => !row.isCash).length
                })`}
              />
              <Tab
                value="activity"
                data-tour="portfolio-activity"
                label={`Activity (${shownActivities.length})`}
              />
            </Tabs>
            {tab === "holdings" ? (
              <>
                <HoldingsGrid
                  rows={holdingRows}
                  accounts={accounts}
                  securities={securities}
                  showAccount={!accountID}
                  onOpenHolding={openHolding}
                />
                <Typography
                  variant="body2"
                  sx={{ color: "text.secondary", mt: 1 }}
                >
                  Values and gains are in CAD. A price or average cost is in
                  the security's currency. A holding's name opens its chart.
                </Typography>
                <SoldHoldings
                  rows={shownSold}
                  accountName={accountName}
                  showAccount={!accountID}
                />
              </>
            ) : (
              <ActivityGrid
                activities={activities}
                accounts={accounts}
                securities={securities}
                accountID={accountID}
                onChange={activityChanged}
                newActivity={newSplit}
                onNewActivityShown={() => setNewSplit(null)}
              />
            )}
          </Box>
        </>
      )}
    </Stack>
  );
}
