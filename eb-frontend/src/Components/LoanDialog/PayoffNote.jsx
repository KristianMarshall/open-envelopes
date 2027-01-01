import { Box } from "@mui/material";
import { loanPayoff } from "../../utils/loan";
import { payoffText } from "../../utils/loanText";

/** When a loan will be paid off, for terms and the balance on `date` */
export default function PayoffNote({ terms, owed, date }) {
  const payoff = loanPayoff(terms, owed, date);
  return (
    <Box
      role="status"
      sx={{ p: 1.75, borderRadius: 2, bgcolor: "action.hover" }}
    >
      {payoffText(payoff, owed)}
    </Box>
  );
}
