import {
  Box,
  IconButton,
  ListItem,
  ListItemButton,
  ListItemText,
  Tooltip,
  Typography,
  alpha,
} from "@mui/material";
import { Link, useLoaderData, useSearchParams } from "react-router";
import { formatMoney, getCurrencyColour } from "../../utils/common";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import {
  Check,
  ExpandLess,
  WatchLater,
  WatchLaterOutlined,
} from "@mui/icons-material";
import { use, useState } from "react";
import { StateContext } from "../../Context";
import AccountCheckDialog from "./AccountCheckDialog";
import { checkedText, isCheckOld } from "./accountCheck";

export default function AccountBalance() {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  const { accounts, investmentBalances = [] } = useLoaderData();
  // Null while any investment account's value is incomplete
  const investmentTotal = investmentBalances.some(({ value }) => value == null)
    ? null
    : investmentBalances.reduce((sum, { value }) => sum + value, 0);
  const { setSnackbar } = use(StateContext);
  // The account being compared with the bank; null = none
  const [checkingID, setCheckingID] = useState(null);
  const checking = accounts.find(({ accountID }) => accountID === checkingID);
  const [viewPending, setViewPending] = useState(false);
  const [isOpen, setIsOpen] = useState(true);
  // Picking another account stays on the Portfolio's Activity tab
  const [params] = useSearchParams();
  const portfolioTab = params.get("tab") === "activity" ? "&tab=activity" : "";

  return (
    <Box data-tour="accounts-panel">
      <ListItem
        secondaryAction={
          <IconButton
            aria-label={isOpen ? "Collapse accounts" : "Expand accounts"}
            aria-expanded={isOpen}
            onClick={() => setIsOpen(!isOpen)}
          >
            <Tooltip title="Toggle Accounts" placement="top">
              <ExpandLess
                sx={{
                  transform: isOpen ? "scale(1,1)" : "scale(1,-1)",
                  transition: "transform 0.4s",
                  right: !isOpen && "0.5rem",
                }}
              />
            </Tooltip>
          </IconButton>
        }
      >
        <Typography variant="h5">Accounts</Typography>
        <Tooltip title="Pending" placement="top">
          <IconButton size="small" onClick={() => setViewPending(!viewPending)}>
            {viewPending ? <WatchLater /> : <WatchLaterOutlined />}
          </IconButton>
        </Tooltip>
      </ListItem>
      {isOpen &&
        accounts.map((account, index) => {
          const balance = viewPending
            ? account.pendingBalance
            : account.balance;
          const balanceFormatted = formatMoney(balance);
          return (
            <ListItem
              key={account.accountID}
              disablePadding
              sx={(theme) => ({
                backgroundColor:
                  viewPending && account.pendingBalance !== account.balance
                    ? alpha(
                        theme.palette.warning.main,
                        index % 2 === 0 ? 0.3 : 0.25,
                      )
                    : undefined,
                borderRadius: "0.5rem",
                marginY: "2px",
              })}
            >
              <ListItemButton
                onClick={() => setCheckingID(account.accountID)}
                sx={{ gap: 1, borderRadius: "0.5rem" }}
              >
                <ListItemText
                  primary={account.accountName}
                  secondary={<LastChecked date={account.accountCheckedDate} />}
                  sx={{ my: 0 }}
                />
                <Typography
                  variant="body2"
                  sx={{ color: getCurrencyColour(balance) }}
                >
                  {balanceFormatted}
                </Typography>
              </ListItemButton>
            </ListItem>
          );
        })}
      {accounts.length === 0 && (
        <ListItem>
          <ListItemText>No accounts setup</ListItemText>
        </ListItem>
      )}
      {isOpen && investmentBalances.length > 0 && (
        <>
          <ListItem>
            <ListItemText
              primary="Investments"
              secondary={
                investmentTotal == null
                  ? "Total incomplete"
                  : formatMoney(investmentTotal)
              }
            />
          </ListItem>
          {investmentBalances.map((account) => (
            <ListItem key={account.portfolioAccountID} disablePadding>
              <ListItemButton
                component={Link}
                nativeButton={false}
                to={`/portfolio?account=${account.portfolioAccountID}${portfolioTab}`}
              >
                <ListItemText primary={account.portfolioAccountName} />
                <Typography variant="body2">
                  {account.value == null
                    ? "Incomplete"
                    : formatMoney(account.value)}
                </Typography>
              </ListItemButton>
            </ListItem>
          ))}
        </>
      )}
      <ListItem>
        <ListItemText />
      </ListItem>
      {checking && (
        <AccountCheckDialog
          key={checkingID}
          account={checking}
          onChecked={(message) => {
            setCheckingID(null);
            setSnackbar({ children: message, severity: "success" });
          }}
          onClose={() => setCheckingID(null)}
        />
      )}
    </Box>
  );
}

// When an account was last compared with the bank, orange after a month
function LastChecked({ date }) {
  const isOld = isCheckOld(date);
  return (
    <Box component="span" sx={{ color: isOld ? "warning.main" : undefined }}>
      {date && !isOld && (
        <Check sx={{ fontSize: "1em", mr: 0.5, verticalAlign: "-0.125em" }} />
      )}
      {checkedText(date)}
    </Box>
  );
}
