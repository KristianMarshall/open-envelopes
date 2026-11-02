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
import { Box, Stack, useTheme } from "@mui/system";
import Grid from "@mui/material/Grid";
import {
  Checkbox,
  FormControl,
  FormControlLabel,
  InputLabel,
  ListItemText,
  MenuItem,
  OutlinedInput,
  Select,
  Switch,
  useMediaQuery,
} from "@mui/material";
import { useMemo, useState } from "react";
import {
  compactCurrencyFormatter,
  currencyFormatterNoCents,
  updateSearchParamsNoNavigation,
} from "../../utils/common";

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

const highlightScope = { highlighted: "series", faded: "global" };

const formatCurrency = (value) => currencyFormatterNoCents.format(value);

// On a phone the charts show the last six months and are shorter
const smallMonthCount = 6;
const chartHeight = 400;
const smallChartHeight = 300;

export default function AccountReports() {
  const submit = useSubmit();
  const searchParams = useMemo(
    () => new URL(window.location.href).searchParams,
    [],
  );
  const theme = useTheme();
  const {
    paddedAccountActivity,
    paddedAccountBalance,
    accounts,
    accountMap,
    categories,
    categoryMap,
    urlFilterCategories,
  } = useLoaderData();

  const isLargerThanMd = useMediaQuery(theme.breakpoints.up("md"));
  const isSmall = useMediaQuery(theme.breakpoints.down("sm"));
  const legendDirection = isSmall ? "horizontal" : "vertical";
  const legendPosition = isSmall
    ? { horizontal: "center", vertical: "bottom" }
    : { horizontal: "end", vertical: "top" };
  const chartHeightNow = isSmall ? smallChartHeight : chartHeight;

  const urlFilterAccounts = searchParams
    .get("accounts")
    ?.split(",")
    ?.map(Number);

  const [accountSelect, setAccountSelect] = useState(
    urlFilterAccounts || accounts.map((a) => a.accountID),
  );
  const [categorySelect, setCategorySelect] = useState(
    urlFilterCategories || [],
  );
  const [stackSwitch, setStackSwitch] = useState(
    searchParams.get("stack") === "true",
  );
  const [legendSwitch, setLegendSwitch] = useState(
    searchParams.get("legend") !== null
      ? searchParams.get("legend") !== "false"
      : isLargerThanMd,
  );

  const changeStack = (checked) => {
    setStackSwitch(checked);
    updateSearchParamsNoNavigation("stack", checked ? true : undefined);
  };
  const changeLegend = (checked) => {
    setLegendSwitch(checked);
    updateSearchParamsNoNavigation("legend", checked ? "true" : "false");
  };

  const filteredAccounts = useMemo(
    () =>
      accountSelect.length !== 0
        ? accounts.filter((account) =>
            accountSelect.includes(account.accountID),
          )
        : accounts,
    [accountSelect, accounts],
  );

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
          <InputLabel id="category-select-label">Filter Categories</InputLabel>
          <Select
            labelId="category-select-label"
            id="category-select"
            multiple
            autoWidth
            value={categorySelect}
            label="Filter Categories"
            input={<OutlinedInput label="Tag" />}
            renderValue={(selected) =>
              selected.length === 0
                ? "All Categories"
                : selected
                    .map((categoryId) => categoryMap[categoryId]?.categoryName)
                    .join(", ")
            }
            onChange={(e) => {
              setCategorySelect(e.target.value);
              if (e.target.value.length === 0)
                searchParams.delete("filterCategories");
              else
                searchParams.set("filterCategories", e.target.value.join(","));
              submit(searchParams);
            }}
          >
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
        <FormControl
          variant="outlined"
          sx={{ minWidth: { sm: 225 }, width: { xs: "100%", sm: "auto" } }}
        >
          <InputLabel id="account-select-label">Filter Accounts</InputLabel>
          <Select
            labelId="account-select-label"
            id="account-select"
            multiple
            autoWidth
            value={accountSelect}
            label="Filter Accounts"
            input={<OutlinedInput label="Tag" />}
            renderValue={(selected) =>
              selected.length === accounts.length
                ? "All Accounts"
                : selected
                    .map((accountId) => accountMap[accountId].accountName)
                    .join(", ")
            }
            onChange={(e) => {
              setAccountSelect(e.target.value);

              updateSearchParamsNoNavigation(
                "accounts",
                e.target.value === accounts.length
                  ? undefined
                  : e.target.value.join(","),
              );
            }}
          >
            {accounts.map((account) => (
              <MenuItem key={account.accountID} value={account.accountID}>
                <Checkbox
                  checked={accountSelect.indexOf(account.accountID) > -1}
                />
                <ListItemText primary={account.accountName} />
              </MenuItem>
            ))}
          </Select>
        </FormControl>

        {/* Under sm the chart options and the month selector share one row
            below the selects; from sm up the wrapper vanishes and the switches
            and month selector flow as before */}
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
          {isSmall ? (
            <ChartOptions
              legend={legendSwitch}
              stack={stackSwitch}
              onLegendChange={changeLegend}
              onStackChange={changeStack}
            />
          ) : (
            <Stack direction="column">
              <FormControlLabel
                control={
                  <Switch
                    checked={stackSwitch}
                    onChange={(e) => changeStack(e.target.checked)}
                  />
                }
                label="Stack"
              />

              <FormControlLabel
                sx={{ marginRight: "unset" }}
                control={
                  <Switch
                    checked={legendSwitch}
                    onChange={(e) => changeLegend(e.target.checked)}
                  />
                }
                label="Legend"
              />
            </Stack>
          )}

          <MonthSelector />
        </Box>
      </Grid>

      {filteredAccounts.length > 0 && sanitizedAccountActivity.length > 0 ? (
        <Grid size={12} sx={{ maxWidth: maxPageWidth }}>
          <ChartsDataProvider
            dataset={sanitizedAccountActivity}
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
                valueFormatter: compactCurrencyFormatter,
                width: 56,
              },
            ]}
            series={[
              ...filteredAccounts.map((account, index) => ({
                type: "bar",
                dataKey: `income_${account.accountID}`,
                stack: stackSwitch ? "A" : account.accountID,
                label: `${account.accountName} Income`,
                color: colourPalette.income[index],
                valueFormatter: formatCurrency,
                highlightScope,
              })),
              ...filteredAccounts.map((account, index) => ({
                type: "bar",
                dataKey: `expenses_${account.accountID}`,
                stack: stackSwitch ? "A" : account.accountID,
                label: `${account.accountName} Expenses`,
                color: colourPalette.expenses[index],
                valueFormatter: formatCurrency,
                highlightScope,
              })),
              ...(accounts.length === accountSelect.length
                ? [
                    {
                      type: "line",
                      label: "Net",
                      dataKey: "net",
                      color: "#F0A202",
                      showMark: ({ value }) => value !== 0,
                      valueFormatter: formatCurrency,
                    },
                  ]
                : []),
            ]}
          >
            <ChartsWrapper
              legendDirection={legendDirection}
              legendPosition={legendPosition}
              // hideLegend={!legendSwitch}
            >
              {legendSwitch && <ChartsLegend direction={legendDirection} />}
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

      {filteredAccounts.length > 0 && sanitizedAccountBalance.length > 0 ? (
        <Grid size={12} sx={{ maxWidth: maxPageWidth }}>
          <ChartsDataProvider
            dataset={sanitizedAccountBalance}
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
                valueFormatter: compactCurrencyFormatter,
                width: 56,
              },
            ]}
            series={
              filteredAccounts.map((account) => ({
                type: "bar",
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
