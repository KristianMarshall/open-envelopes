// Portfolio dashboard: saved valuations first, then market refresh and activity edits.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLoaderData, useRevalidator, useSearchParams } from "react-router";
import { Alert, Box, Button, IconButton, LinearProgress, MenuItem, Stack, Tab, Tabs, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from "@mui/material";
import { PriceChange, Refresh, Settings } from "@mui/icons-material";
import { DateTime } from "luxon";
import usePageMediaQuery from "../../Hooks/usePageMediaQuery";
import { fetchWrapper } from "../../utils/api";
import { shortDate } from "../../utils/common";
import ActivityGrid from "./ActivityGrid";
import HoldingsGrid from "./HoldingsGrid";
import { AllocationChart, ValueChart } from "./PortfolioCharts";
import { portfolioViewData, samePortfolioAccount, sumKnown } from "./portfolioData";
import { formatCad, signedCurrencyColour } from "./portfolioFormat";
import { ManualPriceDialog } from "./SecurityDialogs";

const settingsPath = "/settings/accounts";
const ranges = { "6M": 6, "1Y": 12, All: null };

function Stat({ label, value, signed }) {
  return (
    <Box role="group" aria-label={label} sx={{ minWidth: 0 }}>
      <Typography variant="body2" sx={{ color: "text.secondary" }}>{label}</Typography>
      <Typography variant="h6" component="p" sx={{ fontWeight: "bold", fontSize: { xs: "1rem", sm: "1.25rem" }, ...(signed && { color: signedCurrencyColour(value) }) }}>
        {signed && value > 0 ? "+" : ""}{formatCad(value)}
      </Typography>
    </Box>
  );
}

export default function Portfolio() {
  const snapshot = useLoaderData();
  const { accounts, date, pricesAt, history } = snapshot;
  const { revalidate } = useRevalidator();
  const [params, setParams] = useSearchParams();
  const wide = usePageMediaQuery("up", "md");
  const small = usePageMediaQuery("down", "sm");
  const [tab, setTab] = useState("holdings");
  const [range, setRange] = useState("1Y");
  const [editPrice, setEditPrice] = useState(false);
  const [addedSecurities, setAddedSecurities] = useState([]);
  const [refresh, setRefresh] = useState(null);
  const requested = params.get("account");
  const { accountByID, activities, holdings, holdingRows } = useMemo(() => portfolioViewData(snapshot), [snapshot]);
  const accountID = accountByID.get(requested)?.portfolioAccountID ?? null;
  const inView = useCallback((row) => !accountID || samePortfolioAccount(row.portfolioAccountID, accountID), [accountID]);
  const shownAccounts = accounts.filter(inView);
  const shownHoldings = holdings.filter(inView);
  const shownActivities = useMemo(() => activities.filter(inView), [activities, inView]);
  const cash = sumKnown(shownAccounts, "cash");
  const incomplete = shownAccounts.some((account) => account.value == null);
  const stale = pricesAt && pricesAt < DateTime.fromISO(date).minus({ days: 3 }).toISODate();
  const missingPrice = shownHoldings.some((row) => row.value == null);
  const pendingBooking = shownActivities.some((row) => row.activityDate <= date &&
    (row.activityAmount == null || row.activityBookingDate > date));
  const rangeStart = ranges[range] == null ? null : DateTime.fromISO(date).minus({ months: ranges[range] }).toISODate();
  const shownHistory = rangeStart ? history.filter((point) => point.date >= rangeStart) : history;
  const securities = [...new Map([...addedSecurities, ...snapshot.securities].map((item) => [item.securityID, item])).values()];
  const onSecurityAdded = (security) => setAddedSecurities((rows) => [...rows.filter((row) => row.securityID !== security.securityID), security]);
  const changeAccount = (event) => {
    const next = new URLSearchParams(params);
    if (event.target.value === "all") next.delete("account");
    else next.set("account", event.target.value);
    setParams(next, { replace: true, preventScrollReset: true });
  };
  const requestRefresh = useCallback((force = false) => {
    setRefresh((current) => ({
      date, busy: true, force, request: (current?.request ?? 0) + 1,
    }));
  }, [date]);
  const hasSecurityActivity = activities.some((row) => row.securityID && row.activityDate <= date);
  const refreshRequest = refresh?.date === date ? refresh.request : undefined;
  const forceRefresh = refreshRequest != null && refresh.force;
  useEffect(() => {
    if (!hasSecurityActivity && refreshRequest == null) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const { failed } = await fetchWrapper({ method: "POST", url: "portfolio/refresh", body: { date, force: forceRefresh } });
        if (!active) return;
        await revalidate();
        if (active) setRefresh({ date, request: refreshRequest, force: forceRefresh, busy: false, failed });
      } catch {
        if (active) setRefresh({ date, request: refreshRequest, force: forceRefresh, busy: false, error: true });
      }
    });
    return () => { active = false; clearTimeout(timer); };
  }, [date, forceRefresh, hasSecurityActivity, refreshRequest, revalidate]);
  const priceState = refresh?.date === date ? refresh : null;
  const refreshing = priceState ? priceState.busy : hasSecurityActivity;

  return (
    <Stack spacing={2} sx={{ maxWidth: 1500, minWidth: 0 }}>
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 2 }}>
        <Box sx={{ display: "grid", gridTemplateColumns: small ? "1fr 1fr" : "repeat(4, auto)", columnGap: small ? 2 : 4, rowGap: 1, mr: "auto", width: small ? "100%" : "auto" }}>
          <Stat label="Total value" value={sumKnown(shownAccounts, "value")} />
          <Stat label="Today" value={sumKnown(shownAccounts, "today")} signed />
          <Stat label="Total gain" value={sumKnown(shownAccounts, "totalGain")} signed />
          <Stat label="Dividends this year" value={sumKnown(shownAccounts, "dividendsThisYear")} />
        </Box>
        <Stack direction="row" spacing={0.5} sx={{ alignItems: "center", width: small ? "100%" : "auto" }}>
          <TextField select size="small" label="Account" value={accountID ?? "all"} onChange={changeAccount} sx={{ minWidth: 145, flex: small ? 1 : "none" }}>
            <MenuItem value="all">All accounts</MenuItem>
            {accounts.map((account) => <MenuItem key={account.portfolioAccountID} value={account.portfolioAccountID}>{account.portfolioAccountName}</MenuItem>)}
          </TextField>
          <Tooltip title="Refresh market prices"><IconButton aria-label="Refresh prices" loading={refreshing} onClick={() => requestRefresh(true)}><Refresh /></IconButton></Tooltip>
          <Tooltip title="Set a manual price"><span><IconButton aria-label="Set a manual price" disabled={!securities.length} onClick={() => setEditPrice(true)}><PriceChange /></IconButton></span></Tooltip>
          <Tooltip title="Investment account settings"><IconButton component={Link} nativeButton={false} to={settingsPath} aria-label="Investment account settings"><Settings /></IconButton></Tooltip>
        </Stack>
      </Box>
      <Typography variant="body2" role="status" sx={{ color: "text.secondary" }}>
        {pricesAt ? `Latest saved closing price: ${shortDate(pricesAt)}` : "No closing prices saved yet"}{refreshing ? " · Refreshing prices…" : ""}
      </Typography>
      {refreshing && <LinearProgress aria-label="Refreshing market prices" />}
      {(priceState?.error || priceState?.failed?.length > 0) && <Alert severity="warning">{priceState.error ? "Price refresh failed." : `Could not refresh ${priceState.failed.join(", ")}.`} Showing saved prices where available.</Alert>}
      {stale && <Alert severity="warning">Saved market prices may be stale. Refresh prices to try again.</Alert>}
      {incomplete && <Alert severity="info">Valuation incomplete.{missingPrice && " A saved price or exchange rate is missing."}{pendingBooking && " Some activity has not booked its CAD cash yet."}</Alert>}
      {!accounts.length ? (
        <Alert severity="info" action={<Button component={Link} nativeButton={false} to={settingsPath}>Open Settings</Button>}>Add an investment account to start tracking your portfolio.</Alert>
      ) : (
        <>
          <Box sx={{ display: "grid", gridTemplateColumns: wide ? "minmax(0, 2fr) minmax(0, 1fr)" : "minmax(0, 1fr)", gap: 3 }}>
            <Box sx={{ minWidth: 0 }}>
              <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between" }}>
                <Typography sx={{ fontWeight: "bold" }}>Value</Typography>
                <ToggleButtonGroup size="small" exclusive value={range} onChange={(_event, next) => next && setRange(next)} aria-label="Time range">
                  {Object.keys(ranges).map((value) => <ToggleButton key={value} value={value}>{value}</ToggleButton>)}
                </ToggleButtonGroup>
              </Stack>
              {shownHistory.some((point) => shownAccounts.some((account) => point[`account${account.portfolioAccountID}`] != null))
                ? <ValueChart accounts={shownAccounts} history={shownHistory} height={small ? 220 : 300} />
                : <Typography variant="body2" sx={{ color: "text.secondary", mt: 2 }}>No complete valuations in this range.</Typography>}
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: "bold", mb: 1 }}>Allocation</Typography>
              {incomplete || cash < 0 || !(cash > 0 || shownHoldings.some((row) => row.value > 0))
                ? <Typography variant="body2" sx={{ color: "text.secondary" }}>{cash < 0 ? "Allocation is unavailable with a negative cash balance." : "No complete allocation to show."}</Typography>
                : <AllocationChart holdings={shownHoldings} cash={cash} size={small ? 160 : 190} />}
            </Box>
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Tabs value={tab} onChange={(_event, next) => setTab(next)} aria-label="Portfolio details" sx={{ mb: 1 }}>
              <Tab value="holdings" label={`Holdings (${shownHoldings.length})`} id="portfolio-tab-holdings" aria-controls="portfolio-holdings" />
              <Tab value="activity" label={`Activity (${shownActivities.length})`} id="portfolio-tab-activity" aria-controls="portfolio-activity" />
            </Tabs>
            {tab === "holdings" ? (
              <Box role="tabpanel" id="portfolio-holdings" aria-labelledby="portfolio-tab-holdings">
                <HoldingsGrid rows={holdingRows.filter(inView)} showAccount={!accountID} />
                <Typography variant="body2" sx={{ color: "text.secondary", mt: 1 }}>Values and gains are in CAD. Prices and average costs are shown in the security’s currency.</Typography>
              </Box>
            ) : (
              <Box role="tabpanel" id="portfolio-activity" aria-labelledby="portfolio-tab-activity">
                <ActivityGrid rows={shownActivities} accounts={accounts} accountID={accountID} date={date} securities={securities}
                  onSecurityAdded={onSecurityAdded} onChange={revalidate} onNewSecurityActivity={requestRefresh} />
              </Box>
            )}
          </Box>
        </>
      )}
      {editPrice && <ManualPriceDialog open date={date} securities={securities} onSaved={revalidate} onClose={() => setEditPrice(false)} />}
    </Stack>
  );
}
