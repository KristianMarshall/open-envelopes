import {
  FormControl,
  InputAdornment,
  InputLabel,
  MenuItem,
  Select,
  TextField,
  Typography,
} from "@mui/material";
import { Box, Stack } from "@mui/system";
import { useState } from "react";
import { useLoaderData } from "react-router";
import { insertOnMouseDown } from "./formulaPointMode";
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

function PaySettings({ tableData, savePay }) {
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

  return (
    <Stack
      spacing={2}
      // More room on top beside the grid, where the top bar's getting-started
      // bar can sit (Components/Topbar/GettingStartedButton.jsx)
      sx={{ p: { xs: 0, lg: 2 }, pt: { lg: 4 }, maxWidth: "25rem" }}
    >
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
    </Stack>
  );
}
