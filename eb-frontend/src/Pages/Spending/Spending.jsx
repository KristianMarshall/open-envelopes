// The Spending page: what came in, what was spent and what was kept over a
// time range that ends with the chosen month, where it went (by group, then a
// group's envelopes, an envelope's vendors and a vendor's transactions) and the
// 12 months up to it side by side. All of it is in the address (`?endDate=`,
// `?range=`, `?group=`, `?envelope=`, `?vendor=`, 0 for the transactions
// without one), so the back button goes up a step. The loader's
// 12 months hold every range, so only another month fetches anything.
import {
  Alert,
  Box,
  Breadcrumbs,
  Link,
  Paper,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useTheme,
} from "@mui/material";
import {
  Link as RouterLink,
  useLoaderData,
  useNavigate,
  useSearchParams,
} from "react-router";
import EnvelopeTransactions from "../../Components/EnvelopeTransactions";
import MonthSelector from "../../Components/MonthSelector";
import MonthlyChart from "./MonthlyChart";
import SpendingFigures from "./SpendingFigures";
import WhereItWent from "./WhereItWent";
import { OTHER_COLOUR, SPENDING_COLOURS } from "./spendingColours";
import {
  DEFAULT_RANGE,
  RANGES,
  monthlySeries,
  monthsInRange,
  rangeInWords,
  spendingLines,
} from "./spendingReport";

export default function Spending() {
  const theme = useTheme();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { report, endDate } = useLoaderData();

  const range = Object.hasOwn(RANGES, searchParams.get("range") ?? "")
    ? searchParams.get("range")
    : DEFAULT_RANGE;
  const months = monthsInRange(range, endDate);
  const when = rangeInWords(months, endDate);

  // A group, envelope or vendor that isn't in these 12 months shows the step above it
  const group = report.groups.find(
    ({ catGroupID }) => catGroupID === Number(searchParams.get("group")),
  );
  const envelope = group?.envelopes.find(
    ({ categoryID }) => categoryID === Number(searchParams.get("envelope")),
  );
  const vendor =
    searchParams.has("vendor") &&
    envelope?.vendors.find(
      ({ vendorID }) => vendorID === Number(searchParams.get("vendor")),
    );
  const selected = vendor || envelope || group;
  // What the selection is split into. A vendor isn't, nor an envelope with only
  // one: those show their transactions.
  const parts = envelope
    ? !vendor && envelope.vendors.length > 1 && envelope.vendors
    : (group?.envelopes ?? report.groups);

  /** This page's address with other parameters; undefined takes one out */
  const addressWith = (changes) => {
    const params = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes))
      if (value === undefined) params.delete(key);
      else params.set(key, value);
    return `?${params}`;
  };
  const addressOf = (item) => {
    if (item.vendorID !== undefined) return addressWith({ vendor: item.vendorID });
    if (item.categoryID !== undefined)
      return addressWith({ envelope: item.categoryID, vendor: undefined });
    return addressWith({
      group: item.catGroupID,
      envelope: undefined,
      vendor: undefined,
    });
  };

  const colours = SPENDING_COLOURS[theme.palette.mode];
  // As spendingLines gives them
  const colourOf = (item, items) => colours[items.indexOf(item)] ?? OTHER_COLOUR;

  return (
    <Stack sx={{ gap: 2, maxWidth: 1500, width: "100%", minWidth: 0 }}>
      <Box
        sx={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
        }}
      >
        <ToggleButtonGroup
          size="small"
          exclusive
          value={range}
          onChange={(_event, value) =>
            value && navigate(addressWith({ range: value }), { replace: true })
          }
          aria-label="Time range"
        >
          {Object.entries(RANGES).map(([key, label]) => (
            <ToggleButton key={key} value={key} sx={{ textTransform: "none" }}>
              {label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <MonthSelector />
      </Box>

      <SpendingFigures report={report} selected={selected} months={months} />

      {report.groups.length === 0 ? (
        <Alert severity="info">
          Nothing spent yet. Once you add purchases on Transactions, this page
          shows where the money goes.
        </Alert>
      ) : (
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 1fr) minmax(0, 1fr)" },
            gap: 2,
          }}
        >
          <Section title="Where it went">
            <Breadcrumbs aria-label="Shown" sx={{ mb: 1 }}>
              <Step
                to={
                  group &&
                  addressWith({
                    group: undefined,
                    envelope: undefined,
                    vendor: undefined,
                  })
                }
              >
                All envelopes
              </Step>
              {group && (
                <Step to={envelope && addressOf(group)}>{group.name}</Step>
              )}
              {envelope && (
                <Step to={vendor && addressOf(envelope)}>{envelope.name}</Step>
              )}
              {vendor && <Step>{vendor.name}</Step>}
            </Breadcrumbs>
            {parts ? (
              <WhereItWent
                lines={spendingLines(parts, months, colours, OTHER_COLOUR)}
                when={when}
                addressOf={addressOf}
              />
            ) : (
              <EnvelopeTransactions
                envelope={envelope}
                vendorID={vendor?.vendorID}
                endDate={endDate}
                months={months}
                when={when}
              />
            )}
          </Section>
          <Section title={selected ? `${selected.name} by month` : "Spent by month"}>
            <MonthlyChart
              months={report.months}
              budget={selected?.budget}
              series={
                parts
                  ? monthlySeries(parts, colours, OTHER_COLOUR)
                  : [
                      {
                        label: "Spent",
                        data: selected.spent,
                        color: colourOf(
                          selected,
                          vendor ? envelope.vendors : group.envelopes,
                        ),
                      },
                    ]
              }
            />
          </Section>
        </Box>
      )}
    </Stack>
  );
}

function Section({ title, children }) {
  return (
    <Paper
      variant="outlined"
      component="section"
      sx={{ p: { xs: 1.5, sm: 2 }, minWidth: 0 }}
    >
      <Typography component="h2" variant="h6" sx={{ mb: 1 }}>
        {title}
      </Typography>
      {children}
    </Paper>
  );
}

// A step of the breadcrumb: a link to it, or where you are now (without `to`)
function Step({ to, children }) {
  if (!to)
    return (
      <Typography variant="body2" aria-current="page">
        {children}
      </Typography>
    );
  return (
    <Link component={RouterLink} to={to} variant="body2" preventScrollReset>
      {children}
    </Link>
  );
}
