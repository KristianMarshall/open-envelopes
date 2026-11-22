// The Portfolio page (MOCK-UP, docs/plans/portfolio-tracker.md): the
// accounts' totals, value over time, allocation, then the holdings and the
// activity log in tabs. Reads the loader's mock data; phase 3 swaps it for
// the API's.
import { use, useState } from "react";
import { useLoaderData } from "react-router";
import {
  Box,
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
import { Refresh, Settings } from "@mui/icons-material";
import usePageMediaQuery from "../../Hooks/usePageMediaQuery";
import { StateContext } from "../../Context";
import { currencyFormatter, getCurrencyColour } from "../../utils/common";
import { AllocationChart, ValueChart } from "./PortfolioCharts";
import HoldingsGrid from "./HoldingsGrid";
import ActivityGrid from "./ActivityGrid";
import { formatPercent } from "./portfolioFormat";

const RANGES = [
  { value: "6M", months: 6 },
  { value: "1Y", months: 12 },
  { value: "All", months: Infinity },
];

/** A figure with its label, and optionally a change under it */
function Stat({ label, value, change, changePct }) {
  return (
    <Box role="group" aria-label={label} sx={{ minWidth: 0 }}>
      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        {label}
      </Typography>
      <Typography
        variant="h6"
        component="p"
        sx={{
          fontWeight: "bold",
          fontSize: { xs: "1rem", sm: "1.25rem" },
          whiteSpace: "nowrap",
          color: change === undefined ? undefined : getCurrencyColour(change),
        }}
      >
        {change === undefined
          ? currencyFormatter.format(value)
          : `${change > 0 ? "+" : ""}${currencyFormatter.format(change)}`}
      </Typography>
      {changePct !== undefined && (
        <Typography
          variant="caption"
          sx={{ color: getCurrencyColour(change), whiteSpace: "nowrap" }}
        >
          {formatPercent(changePct)}
        </Typography>
      )}
    </Box>
  );
}

export default function Portfolio() {
  const {
    accounts,
    holdings,
    holdingRows,
    activities,
    history,
    dividendsThisYear,
    pricesAt,
  } = useLoaderData();
  const { setSnackbar } = use(StateContext);
  const isWide = usePageMediaQuery("up", "md");
  const isSmall = usePageMediaQuery("down", "sm");
  const [accountID, setAccountID] = useState("all");
  const [range, setRange] = useState("1Y");
  const [tab, setTab] = useState("holdings");

  const inView = (row) =>
    accountID === "all" || row.portfolioAccountID === accountID;
  const shownAccounts = accounts.filter(inView);
  const shownHoldings = holdings.filter(inView);
  const shownActivities = activities.filter(inView);
  const cash = shownAccounts.reduce((sum, account) => sum + account.cash, 0);

  const invested = shownHoldings.reduce((sum, row) => sum + row.value, 0);
  const total = invested + cash;
  const today = shownHoldings.reduce((sum, row) => sum + row.dayChange, 0);
  const gain = shownHoldings.reduce((sum, row) => sum + row.gain, 0);
  const cost = shownHoldings.reduce((sum, row) => sum + row.costCad, 0);
  const months = RANGES.find((option) => option.value === range).months;
  const shownHistory = history.slice(-Math.min(months + 1, history.length));

  const notYet = (what) =>
    setSnackbar({ children: `Mock-up: ${what} comes in phase 3` });

  return (
    <Stack sx={{ gap: 2, maxWidth: 1500 }}>
      {/* Figures, then the account filter and the prices' time */}
      <Box
        sx={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 2,
        }}
      >
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr 1fr", sm: "repeat(4, auto)" },
            columnGap: { xs: 2, sm: 4 },
            rowGap: 1,
            mr: { sm: "auto" },
            width: { xs: "100%", sm: "auto" },
          }}
        >
          <Stat label="Total value" value={total} />
          <Stat
            label="Today"
            change={today}
            changePct={(today / (total - today)) * 100}
          />
          <Stat
            label="Total gain"
            change={gain}
            changePct={(gain / cost) * 100}
          />
          <Stat label="Dividends this year" value={dividendsThisYear} />
        </Box>
        <Stack
          direction="row"
          sx={{
            alignItems: "center",
            gap: 1,
            width: { xs: "100%", sm: "auto" },
          }}
        >
          <TextField
            select
            size="small"
            label="Account"
            value={accountID}
            onChange={(event) => setAccountID(event.target.value)}
            sx={{ minWidth: 170, flex: { xs: 1, sm: "none" } }}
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
          <Tooltip title={`Prices as of ${pricesAt}. Refresh`}>
            <IconButton
              aria-label="Refresh prices"
              onClick={() => notYet("refreshing prices")}
            >
              <Refresh />
            </IconButton>
          </Tooltip>
          <Tooltip title="Portfolio accounts">
            <IconButton
              aria-label="Portfolio accounts"
              onClick={() => notYet("the accounts dialog")}
            >
              <Settings />
            </IconButton>
          </Tooltip>
        </Stack>
      </Box>

      {/* Value over time beside the allocation (stacked on narrow pages) */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: isWide ? "minmax(0, 2fr) minmax(0, 1fr)" : "1fr",
          gap: 3,
          alignItems: "start",
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Stack
            direction="row"
            sx={{ alignItems: "center", justifyContent: "space-between" }}
          >
            <Typography variant="subtitle1" sx={{ fontWeight: "bold" }}>
              Value
            </Typography>
            <ToggleButtonGroup
              size="small"
              exclusive
              value={range}
              onChange={(_event, value) => value && setRange(value)}
              aria-label="Time range"
            >
              {RANGES.map((option) => (
                <ToggleButton key={option.value} value={option.value}>
                  {option.value}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </Stack>
          <ValueChart
            accounts={shownAccounts}
            history={shownHistory}
            height={isSmall ? 220 : 300}
          />
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: "bold", mb: 1 }}>
            Allocation
          </Typography>
          <AllocationChart
            holdings={shownHoldings}
            cash={cash}
            size={isSmall ? 160 : 200}
          />
        </Box>
      </Box>

      <Box>
        <Tabs
          value={tab}
          onChange={(_event, value) => setTab(value)}
          sx={{ mb: 1 }}
        >
          <Tab value="holdings" label={`Holdings (${shownHoldings.length})`} />
          <Tab
            value="activity"
            label={`Activity (${shownActivities.length})`}
          />
        </Tabs>
        {tab === "holdings" ? (
          <HoldingsGrid
            rows={holdingRows.filter(inView)}
            showAccount={accountID === "all"}
          />
        ) : (
          <ActivityGrid rows={shownActivities} />
        )}
        {tab === "holdings" && (
          <Typography variant="body2" sx={{ color: "text.secondary", mt: 1 }}>
            Values and gains are in CAD; a USD holding's price and average cost
            are in USD, and its value is converted at today's rate of 1.3975.
          </Typography>
        )}
      </Box>
    </Stack>
  );
}
