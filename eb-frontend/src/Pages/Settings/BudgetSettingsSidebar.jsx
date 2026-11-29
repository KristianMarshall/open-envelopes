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
  currencyFormatter,
  getCurrencyColour,
  monthlyBudget,
} from "../../utils/common";

// The pay fields start from the saved pay (Available to Budget's budget and
// frequency). A change saved elsewhere (the assistant, another tab, an undo)
// revalidates the loader, and the new key starts the fields again from it.
export default function BudgetSettingsSidebar(props) {
  const { paycheque } = useLoaderData();
  return (
    <PaySettings
      key={`${paycheque.categoryBudget}|${paycheque.timeOpID}`}
      {...props}
    />
  );
}

function PaySettings({ tableData, savePay, inline }) {
  const { timeOptions, paycheque } = useLoaderData();

  const [frequencyInput, setFrequencyInput] = useState(
    timeOptions.find((option) => option.timeOpID === paycheque.timeOpID)
      ?.timeOpLength || "",
  );
  const [paychequeInput, setPaychequeInput] = useState(
    paycheque.categoryBudget || "",
  );

  const monthlyIncome = (frequencyInput / 12) * paychequeInput;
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

  // Docked: one column. Above the table (inline): a bordered box as wide as
  // the table, with the totals on the left and the fields on the right from
  // 600px (one column on a phone)
  const Panel = inline ? InlinePanel : DockedPanel;

  return (
    <Panel>
      <Box>
        <Typography variant="h5">To Allocate in Budget</Typography>
        <Typography
          variant="h6"
          sx={{
            color: getCurrencyColour(toAllocate),
            fontWeight: "bold",
          }}
        >
          {currencyFormatter.format(toAllocate)}
        </Typography>
      </Box>
      <div>
        <Typography variant="h5">Monthly Income</Typography>
        <Typography
          variant="h6"
          onMouseDown={insertOnMouseDown("INCOME()")}
          sx={{
            color: getCurrencyColour(monthlyIncome),
            fontWeight: "bold",
          }}
        >
          {currencyFormatter.format(monthlyIncome)}
        </Typography>
      </div>

      <TextField
        id="pay-amount"
        label="Avg Paycheque"
        variant="filled"
        onMouseDown={insertOnMouseDown("PAYCHECK()")}
        fullWidth
        value={paychequeInput}
        onChange={(e) => setPaychequeInput(e.target.value)}
        onBlur={(e) => savePay({ categoryBudget: e.target.value })}
        slotProps={{
          input: {
            startAdornment: <InputAdornment position="start">$</InputAdornment>,
          },
          htmlInput: {
            type: "number",
            inputMode: "numeric",
          },
        }}
      />
      <FormControl variant="filled" fullWidth>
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
    </Panel>
  );
}

function DockedPanel({ children }) {
  return (
    <Stack spacing={2} sx={{ maxWidth: "25rem" }}>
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
        display: "grid",
        gap: 2,
        alignItems: "center",
        gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
        gridTemplateRows: { sm: "auto auto" },
        gridAutoFlow: { sm: "column" },
      }}
    >
      {children}
    </Paper>
  );
}
