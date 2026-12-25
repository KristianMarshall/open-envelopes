import {
  FormControl,
  InputAdornment,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  TextField,
  Typography,
} from "@mui/material";
import { Box, Stack } from "@mui/system";
import { useState } from "react";
import { useLoaderData } from "react-router";
import { insertOnMouseDown } from "./formulaPointMode";
import { SETTINGS_TABLE_WIDTH } from "./settingsTableWidth";
import {
  formatMoney,
  getCurrencyColour,
  monthlyBudget,
} from "../../utils/common";
import {
  canTrackPaydays,
  hasExtraPaydays,
  monthlyNeeds,
  monthlyPay,
} from "../../utils/paydays";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import ExtraPaychequeChoice from "../../Components/ExtraPaychequeChoice";
import PaydayField from "./PaydayField";
import PayFold from "./PayFold";
import UpcomingPaydays from "./UpcomingPaydays";

// The pay fields start from the saved pay (Available to Budget's budget and
// frequency). A change saved elsewhere (the assistant, another tab, an undo)
// revalidates the loader, and a field whose saved value changed starts again
// from it. The fields stay mounted: rebuilding them (a `key` on the saved pay)
// closed the Frequency list when it was opened while the pay was saving.
export default function BudgetSettingsSidebar({ tableData, savePay, inline }) {
  const { timeOptions, paycheque } = useLoaderData();
  // To Allocate and Monthly Income follow privacy mode; the paycheque field
  // keeps the real amount, like every field being edited
  usePrivacyMode();

  const lengthOf = (timeOpID) =>
    timeOptions.find((option) => option.timeOpID === timeOpID)?.timeOpLength ||
    "";
  const [frequencyInput, setFrequencyInput] = useState(() =>
    lengthOf(paycheque.timeOpID),
  );
  const [paychequeInput, setPaychequeInput] = useState(
    paycheque.categoryBudget || "",
  );
  const [bonusInput, setBonusInput] = useState(paycheque.payBonus);
  // The saved pay the fields last started from (React's way of following a
  // prop: set state while rendering, only when it changed)
  const [saved, setSaved] = useState(paycheque);
  if (
    paycheque.categoryBudget !== saved.categoryBudget ||
    paycheque.timeOpID !== saved.timeOpID ||
    paycheque.payBonus !== saved.payBonus
  ) {
    setSaved(paycheque);
    if (paycheque.categoryBudget !== saved.categoryBudget)
      setPaychequeInput(paycheque.categoryBudget || "");
    if (paycheque.timeOpID !== saved.timeOpID)
      setFrequencyInput(lengthOf(paycheque.timeOpID));
    if (paycheque.payBonus !== saved.payBonus)
      setBonusInput(paycheque.payBonus);
  }

  // The pay as the fields have it
  const pay = {
    categoryBudget: Number(paychequeInput),
    timeOpLength: frequencyInput || 0,
    payDate: paycheque.payDate,
    payBonus: bonusInput,
  };
  const monthlyIncome = monthlyPay(pay);
  // Each envelope's budget as a monthly amount
  const totalBudgeted = tableData.reduce(
    (acc, row) =>
      monthlyBudget(
        row?.categoryBudget,
        timeOptions.find((option) => option.timeOpID === row?.timeOpID)
          ?.timeOpLength,
      ) + acc,
    0,
  );
  const toAllocate = monthlyIncome - totalBudgeted;

  const toAllocateAmount = (
    <Typography
      variant="h6"
      sx={{
        color: getCurrencyColour(toAllocate),
        fontWeight: "bold",
      }}
    >
      {formatMoney(toAllocate)}
    </Typography>
  );

  // Docked: one column. Above the table (inline): To Allocate in a strip that
  // sticks under the top bar while the page scrolls (ToAllocateBar), then a
  // bordered box as wide as the table. The pay's fields and paydays fold away
  // (PayFold); above the table they are side by side from 600px
  const Panel = inline ? InlinePanel : DockedPanel;

  return (
    <>
      {inline && <ToAllocateBar>{toAllocateAmount}</ToAllocateBar>}
      <Panel>
        {!inline && (
          <Box data-tour="to-allocate">
            <Typography variant="h5">To Allocate in Budget</Typography>
            {toAllocateAmount}
          </Box>
        )}
        <Box data-tour="monthly-income">
          <Typography variant="h5">Monthly Income</Typography>
          <Typography
            variant="h6"
            onMouseDown={insertOnMouseDown("INCOME()")}
            sx={{
              color: getCurrencyColour(monthlyIncome),
              fontWeight: "bold",
            }}
          >
            {formatMoney(monthlyIncome)}
          </Typography>
        </Box>

        <PayFold
          pay={pay}
          frequency={
            timeOptions.find((option) => option.timeOpLength === frequencyInput)
              ?.timeOpName
          }
        >
          <PayColumns inline={inline}>
            <Stack spacing={2}>
              <TextField
                id="pay-amount"
                data-tour="pay"
                label="Avg Paycheque"
                variant="filled"
                onMouseDown={insertOnMouseDown("PAYCHECK()")}
                fullWidth
                value={paychequeInput}
                onChange={(e) => setPaychequeInput(e.target.value)}
                onBlur={(e) => savePay({ categoryBudget: e.target.value })}
                // Enter saves it too (it leaves the field), as in a table's cell
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.target.blur();
                }}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">$</InputAdornment>
                    ),
                  },
                  htmlInput: {
                    type: "number",
                    inputMode: "numeric",
                  },
                }}
              />
              <FormControl data-tour="frequency" variant="filled" fullWidth>
                <InputLabel id="frequency-select-label">Frequency</InputLabel>
                <Select
                  labelId="frequency-select-label"
                  id="frequency-select"
                  value={frequencyInput}
                  fullWidth
                  onChange={(e) => {
                    setFrequencyInput(e.target.value);
                    savePay({
                      timeOpID: timeOptions.find(
                        (option) => option.timeOpLength === e.target.value,
                      ).timeOpID,
                    });
                  }}
                >
                  {timeOptions.map((option) => (
                    <MenuItem key={option.timeOpID} value={option.timeOpLength}>
                      {option.timeOpName}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
              {canTrackPaydays(pay.timeOpLength) && (
                <Stack spacing={2} data-tour="paydays">
                  <PaydayField
                    pay={pay}
                    onSave={(payDate) => savePay({ payDate })}
                  />
                  {hasExtraPaydays(pay.timeOpLength) && (
                    <Box data-tour="extra-paycheque">
                      <ExtraPaychequeChoice
                        pay={pay}
                        onChange={(payBonus) => {
                          setBonusInput(payBonus);
                          savePay({ payBonus });
                        }}
                      />
                    </Box>
                  )}
                </Stack>
              )}
            </Stack>
            {pay.payDate && canTrackPaydays(pay.timeOpLength) && (
              <Stack spacing={2}>
                <UpcomingPaydays
                  pay={pay}
                  needs={monthlyNeeds(tableData, timeOptions)}
                />
              </Stack>
            )}
          </PayColumns>
        </PayFold>
      </Panel>
    </>
  );
}

// What's left to budget, above the pay box, sticking just under the top bar
// (56px on a phone, 64px from 600px) as the page scrolls, so it stays in
// view while the envelopes' budgets are filled in. It's a sibling of the
// box and the table (BudgetSettings renders the pay outside the table's
// Grid), since a sticky element only sticks within its parent.
function ToAllocateBar({ children }) {
  return (
    <Box
      data-tour="to-allocate"
      sx={{
        position: "sticky",
        top: { xs: 56, sm: 64 },
        // Over the table's rows as they scroll under it
        zIndex: 3,
        width: SETTINGS_TABLE_WIDTH,
        maxWidth: "100%",
        display: "flex",
        alignItems: "baseline",
        justifyContent: "space-between",
        gap: 2,
        py: 1,
        mb: 1,
        bgcolor: "background.default",
        borderBottom: 1,
        borderColor: "divider",
      }}
    >
      <Typography variant="subtitle1" component="h3">
        To Allocate in Budget
      </Typography>
      {children}
    </Box>
  );
}

// The fields, then the paydays: one column, or two above the table from 600px
function PayColumns({ inline, children }) {
  return (
    <Box
      sx={{
        display: "grid",
        gap: 2,
        alignItems: "start",
        gridTemplateColumns: { xs: "1fr", sm: inline ? "1fr 1fr" : "1fr" },
      }}
    >
      {children}
    </Box>
  );
}

function DockedPanel({ children }) {
  return (
    // As wide as its title: the longer texts wrap
    <Stack spacing={2} sx={{ width: "15.5rem" }}>
      {children}
    </Stack>
  );
}

function InlinePanel({ children }) {
  return (
    <Paper
      variant="outlined"
      sx={{
        width: SETTINGS_TABLE_WIDTH,
        maxWidth: "100%",
        p: 2,
        mb: 2,
      }}
    >
      <Stack spacing={2}>{children}</Stack>
    </Paper>
  );
}
