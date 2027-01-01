import { Box } from "@mui/material";
import { DateTime } from "luxon";
import { loanPayoff } from "../../utils/loan";
import { payoffText } from "../../utils/loanText";

/** When a loan will be paid off, for terms and a balance that are filled in */
export default function PayoffNote({ terms, owed }) {
  const payoff = loanPayoff(terms, owed, DateTime.now().toISODate());
  return (
    <Box
      role="status"
      sx={{ p: 1.75, borderRadius: 2, bgcolor: "action.hover" }}
    >
      {payoffText(payoff, owed)}
    </Box>
  );
}
