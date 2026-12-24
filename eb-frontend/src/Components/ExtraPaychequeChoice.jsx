import { useId } from "react";
import {
  FormControl,
  FormControlLabel,
  FormLabel,
  Radio,
  RadioGroup,
  Typography,
} from "@mui/material";
import { usePrivacyMode } from "../Privacy/privacyMode";
import { formatMoney } from "../utils/common";
import { monthlyPay, paydayWords } from "../utils/paydays";

/**
 * For bi-weekly or weekly pay: whether a month's third (or fifth) paycheque is
 * a bonus or counted in the monthly income, each with the income it plans on.
 *
 * @param {object} pay - See utils/paydays.js
 * @param {(payBonus: boolean) => void} onChange
 * @param {boolean} [now] - the saved choice, to mark it as the one in use
 */
export default function ExtraPaychequeChoice({ pay, onChange, now }) {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  const labelId = useId();
  const { usual, most, extra } = paydayWords(pay.timeOpLength);
  const incomeText = (payBonus) =>
    `${formatMoney(monthlyPay({ ...pay, payBonus }))} a month${payBonus === now ? ", as now" : ""}`;
  return (
    <FormControl>
      <FormLabel
        id={labelId}
        sx={{ color: "text.primary", fontWeight: "bold" }}
      >
        When a month has {most} paycheques
      </FormLabel>
      <RadioGroup
        aria-labelledby={labelId}
        value={pay.payBonus ? "bonus" : "counted"}
        onChange={(event) => onChange(event.target.value === "bonus")}
      >
        <Choice
          value="bonus"
          title={`The ${extra} is a bonus`}
          detail={`Plan on ${usual}: ${incomeText(true)}`}
        />
        <Choice
          value="counted"
          title="Count it in my budget"
          detail={`Plan on the average: ${incomeText(false)}`}
        />
      </RadioGroup>
    </FormControl>
  );
}

function Choice({ value, title, detail }) {
  return (
    <FormControlLabel
      value={value}
      control={<Radio />}
      sx={{ mt: 1 }}
      label={
        <>
          {title}
          <Typography
            component="span"
            variant="body2"
            sx={{ display: "block", color: "text.secondary" }}
          >
            {detail}
          </Typography>
        </>
      }
    />
  );
}
