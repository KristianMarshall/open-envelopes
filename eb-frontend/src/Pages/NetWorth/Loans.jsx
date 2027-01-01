import { useState } from "react";
import { Box, ButtonBase, Paper, Typography } from "@mui/material";
import { DateTime } from "luxon";
import LoanDialog from "../../Components/LoanDialog";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { formatMoney } from "../../utils/common";
import { loanPayoff } from "../../utils/loan";
import { payoffText } from "../../utils/loanText";
import LoanCheckDialog from "./LoanCheckDialog";
import LoanDetails from "./LoanDetails";
import { checkedText, loansToday } from "./loanWords";

/**
 * The Net Worth page's loans (docs/code/loans.md): what is owed on each today,
 * and the dialogs of the one that is opened. The page shows it only when there
 * is a loan. `entries` are the loader's, `addEntry(row)` saves a new one and
 * `onChange` reloads the page.
 */
export default function Loans({ loans, entries, addEntry, onChange }) {
  usePrivacyMode();
  const today = DateTime.now().toISODate();
  const [openID, setOpenID] = useState();
  // Over the details: "check" or "edit"
  const [dialog, setDialog] = useState();
  const all = loansToday(loans, entries, today);
  // Gone when it stops being a loan
  const opened = all.find(({ loan }) => loan.netWorthCatID === openID);

  return (
    <Paper variant="outlined" component="section" aria-label="Loans">
      <Typography component="h2" sx={{ px: 2, py: 1.25, fontWeight: 500 }}>
        Loans
      </Typography>
      {all.map(({ loan, status }) => (
        <ButtonBase
          key={loan.netWorthCatID}
          onClick={() => setOpenID(loan.netWorthCatID)}
          sx={{
            display: "block",
            width: "100%",
            textAlign: "left",
            px: 2,
            py: 1.25,
            borderTop: 1,
            borderColor: "divider",
            "&:hover": { bgcolor: "action.hover" },
          }}
        >
          <LoanLines loan={loan} status={status} today={today} />
        </ButtonBase>
      ))}
      {opened && (
        <LoanDetails
          {...opened}
          today={today}
          onCheck={() => setDialog("check")}
          onEdit={() => setDialog("edit")}
          onClose={() => setOpenID(undefined)}
        />
      )}
      {opened && dialog === "check" && (
        <LoanCheckDialog
          {...opened}
          statusOn={(date) => loansToday([opened.loan], entries, date)[0].status}
          addEntry={addEntry}
          onClose={() => setDialog(undefined)}
        />
      )}
      {opened && dialog === "edit" && (
        <LoanDialog
          loan={opened.loan}
          owed={opened.status?.owed}
          onSaved={onChange}
          onClose={() => setDialog(undefined)}
        />
      )}
    </Paper>
  );
}

function LoanLines({ loan, status, today }) {
  const details = status
    ? [
        payoffText(loanPayoff(loan, status.owed, today), status.owed),
        checkedText(status, today),
      ]
    : ["Enter what is owed to start"];
  return (
    <>
      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
        <Typography noWrap sx={{ minWidth: 0, fontWeight: 500 }}>
          {loan.netWorthCatName}
        </Typography>
        {status && (
          <Typography
            sx={{
              flexShrink: 0,
              color: status.owed > 0 ? "error.light" : undefined,
            }}
          >
            {formatMoney(0 - status.owed)}
          </Typography>
        )}
      </Box>
      {details.map((line) => (
        <Typography
          key={line}
          variant="body2"
          sx={{ color: "text.secondary" }}
        >
          {line}
        </Typography>
      ))}
    </>
  );
}
