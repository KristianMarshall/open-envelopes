import { Box, ButtonBase, Link, Typography } from "@mui/material";
import { UploadFile } from "@mui/icons-material";
import { formatMoney } from "../../../utils/common";
import { dayText } from "./importText";
import Money from "./Money";

/**
 * The first file from a bank: three of its transactions as they were read, and
 * the accounts they may be for. A tap on one goes on.
 */
export default function AccountScreen({
  fileName,
  rows,
  accounts,
  balances,
  onPick,
  onFixColumns,
}) {
  const dates = rows.map((row) => row.date).sort();
  return (
    <>
      <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
        <UploadFile color="primary" sx={{ fontSize: 36 }} />
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontWeight: 500 }}>
            {rows.length} transaction{rows.length === 1 ? "" : "s"}
          </Typography>
          <Typography
            variant="body2"
            sx={{ color: "text.secondary", overflowWrap: "anywhere" }}
          >
            {dayText(dates[0])} to {dayText(dates.at(-1))}, from {fileName}
          </Typography>
        </Box>
      </Box>
      <Box>
        {sample(rows).map((row) => (
          <Box
            key={row.line}
            sx={{
              display: "flex",
              gap: 2,
              py: 1.25,
              borderTop: 1,
              borderColor: "divider",
            }}
          >
            <Typography
              variant="body2"
              sx={{ color: "text.secondary", whiteSpace: "nowrap" }}
            >
              {dayText(row.date)}
            </Typography>
            <Typography variant="body2" noWrap sx={{ flex: 1, minWidth: 0 }}>
              {row.vendorName || row.memo}
            </Typography>
            <Money amount={row.amount} />
          </Box>
        ))}
        <Typography
          variant="body2"
          sx={{
            color: "text.secondary",
            borderTop: 1,
            borderColor: "divider",
            pt: 1.5,
          }}
        >
          Do these look wrong?{" "}
          <Link component="button" variant="body2" onClick={onFixColumns}>
            Fix the columns
          </Link>
        </Typography>
      </Box>
      <Box>
        <Typography variant="h6" component="h3" sx={{ mb: 1.5 }}>
          Which account are they from?
        </Typography>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1.25 }}>
          {accounts.map((account) => (
            <ButtonBase
              key={account.accountID}
              onClick={() => onPick(account.accountID)}
              sx={{
                display: "flex",
                justifyContent: "space-between",
                gap: 2,
                px: 2.5,
                minHeight: 60,
                border: 1,
                borderColor: "divider",
                borderRadius: 2,
                "&:hover, &:focus-visible": { bgcolor: "action.hover" },
              }}
            >
              <Typography sx={{ fontWeight: 500 }}>
                {account.accountName}
              </Typography>
              <Typography variant="body2" sx={{ color: "text.secondary" }}>
                {formatMoney(balances[account.accountID] ?? 0)}
              </Typography>
            </ButtonBase>
          ))}
        </Box>
        <Typography variant="body2" sx={{ color: "text.secondary", mt: 1.5 }}>
          Files like this one go there from now on.
        </Typography>
      </Box>
    </>
  );
}

// The first two, and one with money the other way when there is one
function sample(rows) {
  const first = rows.slice(0, 2);
  const other = rows
    .slice(2)
    .find((row) => row.amount > 0 !== rows[0].amount > 0);
  return [...first, other ?? rows[2]].filter(Boolean);
}
