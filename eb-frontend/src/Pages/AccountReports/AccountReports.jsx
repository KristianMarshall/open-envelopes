import { useLoaderData, useSubmit } from "react-router";
import {
  BarPlot,
  LinePlot,
  ChartsXAxis,
  ChartsYAxis,
  ChartsDataProvider,
  ChartsReferenceLine,
  ChartsTooltip,
  ChartsAxisHighlight,
  mangoFusionPalette,
  MarkPlot,
  ChartsSurface,
  ChartsWrapper,
  ChartsLegend,
} from "#mui-x/charts";
import MonthSelector from "../../Components/MonthSelector";
import ChartOptions from "../../Components/ChartOptions";
import { Box, useTheme } from "@mui/system";
import Grid from "@mui/material/Grid";
import {
  Checkbox,
  FormControl,
  InputLabel,
  ListItemText,
  MenuItem,
  OutlinedInput,
  Select,
} from "@mui/material";
import usePageMediaQuery from "../../Hooks/usePageMediaQuery";
import useSavedSetting from "../../SavedLayouts/useSavedSetting";
import { useMemo, useRef, useState } from "react";
import {
  formatMoneyNoCents,
  moneyAxisFormatter,
  updateSearchParamsNoNavigation,
} from "../../utils/common";
import { usePrivacyMode } from "../../Privacy/privacyMode";

const maxPageWidth = 1500;

const colourPalette = {
  income: [
    "#006d2c",
    "#238b45",
    "#41ab5d",
    "#74c476",
    "#a1d99b",
    "#c7e9c0",
    "#e5f5e0",
    "#f7fcf5",
  ],
  expenses: [
    "#a50f15",
    "#cb181d",
    "#ef3b2c",
    "#fb6a4a",
    "#fc9272",
    "#fcbba1",
    "#fee0d2",
    "#fff5f0",
  ],
};

// MenuItem value for the "Select all" / "Deselect all" entry; it is never a
// category ID, so it is handled in onChange and never reaches state or the URL
const toggleAllValue = "toggle-all";

// Series IDs are stable across month changes and loader reloads, so the hidden
// state (kept in the URL, one param per chart) survives both
const activitySeriesTypes = { net: "line" };
const hiddenParams = { activity: "hiddenActivity", balance: "hiddenBalance" };

const readHidden = (searchParams, key) =>
  searchParams.get(hiddenParams[key])?.split(",").filter(Boolean) ?? [];

const highlightScope = { highlighted: "series", faded: "global" };

// The tooltips' amounts; the axes' labels are moneyAxisFormatter's
const formatCurrency = (value) => formatMoneyNoCents(value);

// On a phone the charts show the last six months and are shorter
const smallMonthCount = 6;
const chartHeight = 400;
const smallChartHeight = 300;

export default function AccountReports() {
  const submit = useSubmit();
  // Privacy mode hides the charts' axis labels and tooltip amounts
  const amountsHidden = usePrivacyMode();
  const searchParams = useMemo(
    () => new URL(window.location.href).searchParams,
    [],
  );
  const theme = useTheme();
  const {
    paddedAccountActivity,
    paddedAccountBalance,
    accounts,
    categories,
    categoryMap,
    urlFilterCategories,
  } = useLoaderData();

  const isLargerThanMd = usePageMediaQuery("up", "md");
  const isSmall = usePageMediaQuery("down", "sm");
  const legendDirection = isSmall ? "horizontal" : "vertical";
  const legendPosition = isSmall
    ? { horizontal: "center", vertical: "bottom" }
    : { horizontal: "end", vertical: "top" };
  const chartHeightNow = isSmall ? smallChartHeight : chartHeight;

  const [categorySelect, setCategorySelect] = useState(
    urlFilterCategories || [],
  );
  const allCategoriesSelected =
    categories.length > 0 && categorySelect.length === categories.length;
  // A shared link's switches win over the ones saved on this device
  const [stackSwitch, setStackSwitch] = useSavedSetting(
    "accountReportsChart",
    "stacked",
    false,
    searchParams.get("stack") !== null
      ? searchParams.get("stack") === "true"
      : undefined,
  );
  // Phone-width and wider screens keep their own choice (the Fold's cover and
  // inner screens), as their defaults differ
  const [legendSwitch, setLegendSwitch] = useSavedSetting(
    "accountReportsChart",
    isSmall ? "legendPhone" : "legend",
    isLargerThanMd,
    searchParams.get("legend") !== null
      ? searchParams.get("legend") !== "false"
      : undefined,
  );

  const [hiddenActivity, setHiddenActivity] = useState(() =>
    readHidden(searchParams, "activity"),
  );
  const [hiddenBalance, setHiddenBalance] = useState(() =>
    readHidden(searchParams, "balance"),
  );
  const lastLegendClickRef = useRef({ activity: null, balance: null });

  const activitySeriesIds = [
    ...accounts.flatMap((account) => [
      `income_${account.accountID}`,
      `expenses_${account.accountID}`,
    ]),
    "net",
  ];
  const balanceSeriesIds = accounts.map(
    (account) => `accountBalance_${account.accountID}`,
  );

  const hiddenItemsFor = (ids, typeOf) =>
    ids.map((seriesId) => ({ type: typeOf(seriesId), seriesId }));
  const activityHiddenItems = useMemo(
    () =>
      hiddenItemsFor(hiddenActivity, (id) => activitySeriesTypes[id] ?? "bar"),
    [hiddenActivity],
  );
  const balanceHiddenItems = useMemo(
    () => hiddenItemsFor(hiddenBalance, () => "bar"),
    [hiddenBalance],
  );
  const handleActivityLegendItemClick = (event, item) => {
    const isSolo =
      hiddenActivity.length === activitySeriesIds.length - 1 &&
      !hiddenActivity.includes(item.seriesId);
    const previousClick = lastLegendClickRef.current.activity;
    const isDoubleClick =
      event.detail === 2 ||
      (previousClick?.seriesId === item.seriesId &&
        event.timeStamp - previousClick.timeStamp <= 500);
    if (isDoubleClick) {
      const ids =
        previousClick?.seriesId === item.seriesId && previousClick.isSolo
          ? []
          : activitySeriesIds.filter((seriesId) => seriesId !== item.seriesId);
      lastLegendClickRef.current.activity = null;
      setHiddenActivity(ids);
      updateSearchParamsNoNavigation(hiddenParams.activity, ids.join(","));
      return;
    }
    lastLegendClickRef.current.activity = {
      seriesId: item.seriesId,
      isSolo,
      timeStamp: event.timeStamp,
    };
    const ids = hiddenActivity.includes(item.seriesId)
      ? hiddenActivity.filter((seriesId) => seriesId !== item.seriesId)
      : [...hiddenActivity, item.seriesId];
    setHiddenActivity(ids);
    updateSearchParamsNoNavigation(hiddenParams.activity, ids.join(","));
  };
  const handleBalanceLegendItemClick = (event, item) => {
    const isSolo =
      hiddenBalance.length === balanceSeriesIds.length - 1 &&
      !hiddenBalance.includes(item.seriesId);
    const previousClick = lastLegendClickRef.current.balance;
    const isDoubleClick =
      event.detail === 2 ||
      (previousClick?.seriesId === item.seriesId &&
        event.timeStamp - previousClick.timeStamp <= 500);
    if (isDoubleClick) {
      const ids =
        previousClick?.seriesId === item.seriesId && previousClick.isSolo
          ? []
          : balanceSeriesIds.filter((seriesId) => seriesId !== item.seriesId);
      lastLegendClickRef.current.balance = null;
      setHiddenBalance(ids);
      updateSearchParamsNoNavigation(hiddenParams.balance, ids.join(","));
      return;
    }
    lastLegendClickRef.current.balance = {
      seriesId: item.seriesId,
      isSolo,
      timeStamp: event.timeStamp,
    };
    const ids = hiddenBalance.includes(item.seriesId)
      ? hiddenBalance.filter((seriesId) => seriesId !== item.seriesId)
      : [...hiddenBalance, item.seriesId];
    setHiddenBalance(ids);
    updateSearchParamsNoNavigation(hiddenParams.balance, ids.join(","));
  };

  const changeStack = (checked) => {
    setStackSwitch(checked);
    updateSearchParamsNoNavigation("stack", checked ? true : undefined);
  };
  const changeLegend = (checked) => {
    setLegendSwitch(checked);
    updateSearchParamsNoNavigation("legend", checked ? "true" : "false");
  };

  const sanitizedAccountActivity = useMemo(
    () =>
      (isSmall
        ? paddedAccountActivity.slice(-smallMonthCount)
        : paddedAccountActivity
      ).map((row) =>
        Object.fromEntries(
          Object.entries(row).map(([key, value]) => {
            if (key === "date") return [key, value.toFormat("LLL yyyy")];
            if (value === null || value === undefined) return [key, 0];
            if (typeof value === "number" && !Number.isFinite(value))
              return [key, 0];
            return [key, value];
          }),
        ),
      ),
    [paddedAccountActivity, isSmall],
  );

  const sanitizedAccountBalance = useMemo(
    () =>
      (isSmall
        ? paddedAccountBalance.slice(-smallMonthCount)
        : paddedAccountBalance
      ).map((row) =>
        Object.fromEntries(
          Object.entries(row).map(([key, value]) => {
            if (key === "date") return [key, value.toFormat("LLL yyyy")];
            if (value === null || value === undefined) return [key, 0];
            if (typeof value === "number" && !Number.isFinite(value))
              return [key, 0];
            return [key, value];
          }),
        ),
      ),
    [paddedAccountBalance, isSmall],
  );

  return (
    <Grid container sx={{ justifyContent: "center" }}>
      <Grid
        size={12}
        sx={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: { xs: "flex-start", sm: "flex-end" },
          alignItems: "center",
          gap: 2,
          maxWidth: maxPageWidth,
        }}
      >
        <FormControl
          variant="outlined"
          sx={{
            minWidth: { sm: 225 },
            maxWidth: { sm: 500 },
            width: { xs: "100%", sm: "auto" },
          }}
        >
          {/* The picked envelopes are left out of the activity chart */}
          <InputLabel id="category-select-label" shrink>Exclude envelopes</InputLabel>
          <Select
            labelId="category-select-label"
            id="category-select"
            multiple
            autoWidth
            value={categorySelect}
            label="Exclude envelopes"
            displayEmpty
            input={<OutlinedInput label="Exclude envelopes" notched />}
            renderValue={(selected) =>
              selected.length === 0
                ? "None"
                : selected.length === categories.length
                  ? "All excluded"
                  : selected
                      .map(
                        (categoryId) => categoryMap[categoryId]?.categoryName,
                      )
                      .join(", ")
            }
            onChange={(e) => {
              const picked = e.target.value;
              const next = picked.includes(toggleAllValue)
                ? allCategoriesSelected
                  ? []
                  : categories.map((category) => category.categoryID)
                : picked;
              setCategorySelect(next);
              if (next.length === 0) searchParams.delete("filterCategories");
              else searchParams.set("filterCategories", next.join(","));
              submit(searchParams);
            }}
          >
            <MenuItem value={toggleAllValue}>
              <Checkbox
                checked={allCategoriesSelected}
                indeterminate={
                  categorySelect.length > 0 && !allCategoriesSelected
                }
              />
              <ListItemText
                primary={allCategoriesSelected ? "Deselect all" : "Select all"}
              />
            </MenuItem>
            {categories.map((category) => (
              <MenuItem key={category.categoryID} value={category.categoryID}>
                <Checkbox
                  checked={categorySelect.includes(category.categoryID)}
                />
                <ListItemText primary={category.categoryName} />
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        {/* Under sm the chart options and the month selector share one row
            below the select; from sm up the wrapper vanishes and they flow
            beside the select */}
        <Box
          sx={{
            display: { xs: "flex", sm: "contents" },
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            columnGap: 2,
            width: { xs: "100%", sm: "auto" },
          }}
        >
          <ChartOptions
            legend={legendSwitch}
            stack={stackSwitch}
            onLegendChange={changeLegend}
            onStackChange={changeStack}
          />

          <MonthSelector />
        </Box>
      </Grid>

      {accounts.length > 0 && sanitizedAccountActivity.length > 0 ? (
        <Grid size={12} data-tour="account-activity" sx={{ maxWidth: maxPageWidth }}>
          <ChartsDataProvider
            dataset={sanitizedAccountActivity}
            hiddenItems={activityHiddenItems}
            height={chartHeightNow}
            xAxis={[
              {
                id: "months",
                data: sanitizedAccountActivity.map((row) => row.date),
                scaleType: "band",
                height: 56,
              },
            ]}
            yAxis={[
              {
                id: "dollars",
                scaleType: "linear",
                domainSeries:
                  hiddenActivity.length === activitySeriesIds.length
                    ? "all"
                    : "visible",
                valueFormatter: moneyAxisFormatter(amountsHidden),
                width: 56,
              },
            ]}
            series={[
              ...accounts.map((account, index) => ({
                type: "bar",
                id: `income_${account.accountID}`,
                dataKey: `income_${account.accountID}`,
                stack: stackSwitch ? "A" : account.accountID,
                label: `${account.accountName} Income`,
                color: colourPalette.income[index],
                valueFormatter: formatCurrency,
                highlightScope,
              })),
              ...accounts.map((account, index) => ({
                type: "bar",
                id: `expenses_${account.accountID}`,
                dataKey: `expenses_${account.accountID}`,
                stack: stackSwitch ? "A" : account.accountID,
                label: `${account.accountName} Expenses`,
                color: colourPalette.expenses[index],
                valueFormatter: formatCurrency,
                highlightScope,
              })),
              {
                type: "line",
                id: "net",
                label: "Net",
                dataKey: "net",
                color: "#F0A202",
                showMark: ({ value }) => value !== 0,
                valueFormatter: formatCurrency,
              },
            ]}
          >
            <ChartsWrapper
              legendDirection={legendDirection}
              legendPosition={legendPosition}
              // hideLegend={!legendSwitch}
            >
              {legendSwitch && (
                <ChartsLegend
                  direction={legendDirection}
                  onItemClick={handleActivityLegendItemClick}
                />
              )}
              <ChartsSurface>
                <BarPlot />
                <LinePlot />
                <MarkPlot />
                <ChartsXAxis label="Month" position="bottom" axisId="months" />
                <ChartsYAxis position="left" axisId="dollars" />
                <ChartsTooltip trigger="item" />
                <ChartsAxisHighlight x="band" />
                <ChartsReferenceLine
                  y={0}
                  lineStyle={{ stroke: theme.palette.grey[700] }}
                />
              </ChartsSurface>
            </ChartsWrapper>
          </ChartsDataProvider>
        </Grid>
      ) : (
        <Grid size={12} sx={{ maxWidth: maxPageWidth }}>
          <p>No account activity data to display.</p>
        </Grid>
      )}

      {accounts.length > 0 && sanitizedAccountBalance.length > 0 ? (
        <Grid size={12} data-tour="account-balances" sx={{ maxWidth: maxPageWidth }}>
          <ChartsDataProvider
            dataset={sanitizedAccountBalance}
            hiddenItems={balanceHiddenItems}
            colors={mangoFusionPalette}
            height={chartHeightNow}
            xAxis={[
              {
                id: "months",
                data: sanitizedAccountBalance.map((row) => row.date),
                scaleType: "band",
                height: 56,
              },
            ]}
            yAxis={[
              {
                id: "dollars",
                scaleType: "linear",
                domainSeries:
                  hiddenBalance.length === balanceSeriesIds.length
                    ? "all"
                    : "visible",
                valueFormatter: moneyAxisFormatter(amountsHidden),
                width: 56,
              },
            ]}
            series={
              accounts.map((account) => ({
                type: "bar",
                id: `accountBalance_${account.accountID}`,
                dataKey: `accountBalance_${account.accountID}`,
                stack: stackSwitch ? "A" : undefined,
                label: account.accountName,
                valueFormatter: formatCurrency,
                highlightScope,
              })) || []
            }
          >
            <ChartsWrapper
              legendDirection={legendDirection}
              legendPosition={legendPosition}
              // hideLegend={!legendSwitch}
            >
              {legendSwitch && (
                <ChartsLegend
                  direction={legendDirection}
                  onItemClick={handleBalanceLegendItemClick}
                  slotProps={{
                    legend: { padding: { right: isSmall ? 0 : 85 } },
                  }}
                />
              )}
              <ChartsSurface>
                <BarPlot />
                <ChartsXAxis label="Month" position="bottom" axisId="months" />
                <ChartsYAxis position="left" axisId="dollars" />
                <ChartsTooltip />
                <ChartsAxisHighlight x="band" />
                <ChartsReferenceLine
                  y={0}
                  lineStyle={{ stroke: theme.palette.grey[700] }}
                />
              </ChartsSurface>
            </ChartsWrapper>
          </ChartsDataProvider>
        </Grid>
      ) : (
        <Grid size={12} sx={{ maxWidth: maxPageWidth }}>
          <p>No account balance data to display.</p>
        </Grid>
      )}
    </Grid>
  );
}
