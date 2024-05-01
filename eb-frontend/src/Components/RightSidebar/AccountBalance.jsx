import {
  IconButton,
  ListItem,
  ListItemText,
  Skeleton,
  Tooltip,
  Typography,
  alpha,
} from "@mui/material";
import { currencyFormatter, getCurrencyColour } from "../../utils/common";
import {
  ExpandLess,
  WatchLater,
  WatchLaterOutlined,
} from "@mui/icons-material";
import { useState } from "react";
import useProvidedState from "../../Hooks/useProvidedState";

export default function AccountBalance() {
  const {
    rightSidebar: { accounts },
  } = useProvidedState();
  const [viewPending, setViewPending] = useState(false);
  const [isOpen, setIsOpen] = useState(true);

  return (
    <>
      <ListItem
        secondaryAction={
          <IconButton onClick={() => setIsOpen(!isOpen)}>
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
        (accounts?.map((account, index) => {
          const balance = viewPending
            ? account.pendingBalance
            : account.balance;
          const balanceFormatted = currencyFormatter.format(balance);
          return (
            <ListItem
              key={account.accountID}
              sx={(theme) => ({
                backgroundColor:
                  viewPending && account.pendingBalance !== account.balance
                    ? alpha(
                        theme.palette.warning.main,
                        index % 2 === 0 ? 0.3 : 0.25
                      )
                    : undefined,
                borderRadius: "0.5rem",
                marginY: "2px",
              })}
              secondaryAction={
                <ListItemText
                  primary={balanceFormatted}
                  primaryTypographyProps={{
                    color: getCurrencyColour(balance),
                  }}
                />
              }
            >
              <ListItemText primary={account.accountName} />
            </ListItem>
          );
        }) ||
          Array(3)
            .fill()
            .map((_, index) => (
              <ListItem key={index}>
                <ListItemText primary={<Skeleton variant="text" />} />
              </ListItem>
            )))}
      {accounts?.length === 0 && (
        <ListItem>
          <ListItemText>No accounts setup</ListItemText>
        </ListItem>
      )}
      <ListItem>
        <ListItemText />
      </ListItem>
    </>
  );
}
