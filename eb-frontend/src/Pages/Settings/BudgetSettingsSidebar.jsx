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
import {
  currencyFormatter,
  getCurrencyColour,
  monthlyBudget,
} from "../../utils/common";

export default function BudgetSettingsSidebar({
  tableData,
  apiCallUpdateCategory,
}) {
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
    <Stack spacing={2} sx={{ p: { xs: 0, lg: 2 }, maxWidth: "25rem" }}>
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
        fullWidth
        value={paychequeInput}
        onChange={(e) => setPaychequeInput(e.target.value)}
        onBlur={(e) =>
          apiCallUpdateCategory({
            categoryID: 1, //Available to budget ie paycheque
            categoryBudget: e.target.value,
          })
        }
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
            apiCallUpdateCategory({
              categoryID: 1, //Available to budget ie paycheque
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
