// Under the holdings: the securities an account sold all of (the snapshot's
// `soldHoldings`), with their realized gain and dividends; each opens its
// holding view.
import { Box, Typography } from "@mui/material";
import { shortDate } from "../../utils/common";
import HoldingLink from "./HoldingLink";
import { formatCad, formatSignedCad } from "./portfolioFormat";
import { usePrivacyMode } from "../../Privacy/privacyMode";

/** `rows` are the sold holdings in view; the account shows when `showAccount` */
export default function SoldHoldings({ rows, accountName, showAccount }) {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  if (rows.length === 0) return null;
  return (
    <Box component="section" aria-label="Sold" sx={{ mt: 2 }}>
      <Typography variant="subtitle2" component="h3" sx={{ fontWeight: "bold" }}>
        Sold
      </Typography>
      <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
        {rows.map((row) => (
          <Typography
            component="li"
            variant="body2"
            key={`${row.portfolioAccountID}:${row.securityID}`}
            sx={{ py: 0.5, color: "text.secondary" }}
          >
            <HoldingLink
              securityID={row.securityID}
              sx={{ fontWeight: "bold", color: "text.primary" }}
            >
              {row.symbol}
            </HoldingLink>
            {showAccount && ` · ${accountName(row.portfolioAccountID)}`}
            {row.soldOn && ` · sold ${shortDate(row.soldOn)}`}
            {` · realized ${formatSignedCad(row.realized)}`}
            {row.dividends ? ` · dividends ${formatCad(row.dividends)}` : ""}
          </Typography>
        ))}
      </Box>
    </Box>
  );
}
