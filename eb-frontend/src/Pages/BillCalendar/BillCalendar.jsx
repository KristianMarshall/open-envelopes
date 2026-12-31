// The bill calendar: a month of bills and paydays, what is due before the next
// one, and the next 30 days as a list (docs/code/bill-calendar.md)
import { Alert, Box, Link, Paper, Stack, Typography } from "@mui/material";
import { DateTime } from "luxon";
import { useMemo } from "react";
import { Link as RouterLink, useLoaderData } from "react-router";
import usePageMediaQuery from "../../Hooks/usePageMediaQuery";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { formatMoney, formatMoneyNoCents } from "../../utils/common";
import useMoveMoney from "../Dashboard/useMoveMoney";
import useSuggestions from "../Transactions/useSuggestions";
import { AT_END } from "../../Undo/undoResources";
import { push } from "../../Undo/undoStack";
import { saveTransactionRow } from "../../Undo/resources/transaction";
import BillMonth, { TOOLBAR_HEIGHT, WIDE_HEIGHT } from "./BillMonth";
import ComingUpLine from "./ComingUpLine";
import { billCalendar, total } from "./bills";

const LIST_DAYS = 30;

const count = (bills) => `${bills.length} ${bills.length === 1 ? "bill" : "bills"}`;

export default function BillCalendar() {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  const data = useLoaderData();
  const isWide = usePageMediaQuery("up", "lg");
  const now = DateTime.now();
  const { bills, paydays, nextPayday, readyBy } = useMemo(
    () => billCalendar(data, DateTime.now()),
    [data],
  );

  const suggestions = useSuggestions(data, data.categoryBalances);
  const accept = (bill) =>
    suggestions.accept(bill.row, async (transaction) => {
      const saved = await saveTransactionRow({ ...transaction, newRow: true });
      const row = { ...saved, gridRowID: saved.transactionID };
      // No grid shows it here, so the step goes to the history directly
      push({
        resource: "transaction",
        kind: "create",
        data: { entries: [{ id: row.gridRowID, index: AT_END, row }] },
      });
    });

  const { moveMoney, moveMoneyDialog } = useMoveMoney(
    data.categoryBalances.map((one) => ({
      ...one,
      Envelope: one.categoryName,
    })),
  );
  const cover = ({ categoryID, short }) =>
    moveMoney({ categoryID, Balance: -short });

  const paid = bills.filter(({ state }) => state === "paid");
  const unpaid = bills.filter(({ state }) => state !== "paid");
  const beforePayday = unpaid.filter(({ date }) => date < readyBy);
  const monthEnd = now.endOf("month").toISODate();
  const leftThisMonth = unpaid.filter(({ date }) => date <= monthEnd);
  const monthStart = now.startOf("month").toISODate();
  const paidThisMonth = paid.filter(({ date }) => date >= monthStart);

  const listEnd = now.plus({ days: LIST_DAYS }).toISODate();
  const comingUp = [
    ...paydays.filter(({ date }) => date >= now.toISODate()),
    ...unpaid,
  ]
    .filter(({ date }) => date <= listEnd)
    .sort((a, b) => a.date.localeCompare(b.date));

  return (
    <Box sx={{ maxWidth: 1500, mx: "auto" }}>
      <Stack direction="row" sx={{ gap: { xs: 3, sm: 6 }, mb: 1.5, px: 1 }}>
        <Figure
          label={nextPayday ? "Due before payday" : "Due in the next 2 weeks"}
          value={formatMoney(total(beforePayday))}
          detail={
            nextPayday
              ? `${count(beforePayday)} before ${DateTime.fromISO(nextPayday).toFormat("ccc, LLL d")}`
              : count(beforePayday)
          }
        />
        <Figure
          label={`Still due in ${now.toFormat("LLLL")}`}
          value={formatMoney(total(leftThisMonth))}
          detail={`${formatMoneyNoCents(Math.round(total(paidThisMonth)))} paid so far`}
        />
      </Stack>
      {!data.isSuggesting && (
        <Alert severity="info" sx={{ mb: 1.5 }}>
          Suggested transactions are off, so of the bills to come only the ones
          you entered ahead are here.{" "}
          <Link component={RouterLink} to="/settings">
            Turn them on in Settings
          </Link>
        </Alert>
      )}
      <Stack direction={isWide ? "row" : "column"} sx={{ gap: 2 }}>
        <BillMonth bills={bills} paydays={paydays} envelopes={data.categories} />
        <Paper
          variant="outlined"
          component="section"
          aria-labelledby="coming-up"
          sx={[
            { p: 2, boxSizing: "border-box" },
            // In line with the month beside it, below its toolbar
            isWide && {
              width: 380,
              flexShrink: 0,
              mt: `${TOOLBAR_HEIGHT}px`,
              height: WIDE_HEIGHT - TOOLBAR_HEIGHT,
              overflowY: "auto",
            },
          ]}
        >
          <Typography id="coming-up" component="h2" variant="h6">
            Next {LIST_DAYS} days
          </Typography>
          {comingUp.length === 0 ? (
            <Typography variant="body2" sx={{ color: "text.secondary", mt: 1 }}>
              Nothing yet. A bill is expected once it has come three times, and
              one you enter for a later day is here right away.
            </Typography>
          ) : (
            <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
              {comingUp.map((item) => (
                <ComingUpLine
                  key={item.id}
                  item={item}
                  onCover={cover}
                  onAccept={accept}
                  onRefuse={(bill) => suggestions.refuse(bill.row)}
                />
              ))}
            </Box>
          )}
        </Paper>
      </Stack>
      {moveMoneyDialog}
    </Box>
  );
}

function Figure({ label, value, detail }) {
  return (
    <Box role="group" aria-label={label} sx={{ minWidth: 0 }}>
      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        {label}
      </Typography>
      <Typography
        variant="h6"
        component="p"
        sx={{ lineHeight: 1.3, fontWeight: "bold" }}
      >
        {value}
      </Typography>
      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        {detail}
      </Typography>
    </Box>
  );
}
