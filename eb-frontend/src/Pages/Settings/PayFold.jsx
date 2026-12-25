// Budget Config's pay settings, folded behind one line that says what they
// are: they are set once. Open while something is left to put in when the page
// opens (and it stays open then, so the last field doesn't close it), and for
// the getting-started pay tour, whose stops point into it.
import { ExpandMore } from "@mui/icons-material";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Typography,
} from "@mui/material";
import { useState } from "react";
import { useTour } from "../../Components/GettingStarted/tour";
import { formatMoney, shortDate } from "../../utils/common";
import { isPaySetUp, nextPaydays } from "../../utils/paydays";
import { insertOnMouseDown } from "./formulaPointMode";

/**
 * @param {object} pay - See utils/paydays.js
 * @param {string} [frequency] - its name ("Bi-Weekly")
 */
export default function PayFold({ pay, frequency, children }) {
  const [open, setOpen] = useState(() => !isPaySetUp(pay));
  const touring = useTour()?.id === "pay";
  if (touring && !open) setOpen(true);

  return (
    <Accordion
      disableGutters
      square
      elevation={0}
      expanded={open}
      onChange={(_event, expanded) => setOpen(expanded)}
      sx={{
        bgcolor: "transparent",
        backgroundImage: "none",
        borderTop: 1,
        borderColor: "divider",
        // MUI's own line above an accordion
        "&::before": { display: "none" },
      }}
      // The tour points at a field at once
      slotProps={{ transition: touring ? { timeout: 0 } : undefined }}
    >
      <AccordionSummary
        id="pay-fold"
        aria-controls="pay-fold-content"
        expandIcon={<ExpandMore />}
        sx={{ px: 0 }}
      >
        <span>
          <Typography component="span" sx={{ fontWeight: "bold" }}>
            Your pay
          </Typography>
          {!open && <PayInShort pay={pay} frequency={frequency} />}
        </span>
      </AccordionSummary>
      <AccordionDetails sx={{ px: 0, pt: 0 }}>{children}</AccordionDetails>
    </Accordion>
  );
}

function PayInShort({ pay, frequency }) {
  const [next] = nextPaydays(pay, 1);
  return (
    <Typography
      component="span"
      variant="body2"
      sx={{ display: "block", color: "text.secondary" }}
    >
      {/* Typed into a formula, like the field it stands for */}
      <span onMouseDown={insertOnMouseDown("PAYCHECK()")}>
        {[pay.categoryBudget > 0 && formatMoney(pay.categoryBudget), frequency]
          .filter(Boolean)
          .join(" · ") || "Not set yet"}
      </span>
      {next && (
        <span style={{ display: "block" }}>
          Next: {next.toLocaleString({ weekday: "short" })}, {shortDate(next)}
        </span>
      )}
    </Typography>
  );
}
