import {
  IconButton,
  ListItem,
  ListItemText,
  Tooltip,
  Typography,
} from "@mui/material";
import { useLoaderData } from "react-router-dom";
import { currencyFormatter, getCurrencyColour } from "../../utils/common";
import { WatchLater, WatchLaterOutlined } from "@mui/icons-material";
import { useState } from "react";

export default function AccountBalance() {
  const { accounts } = useLoaderData();
  const [viewPending, setViewPending] = useState(false);

  return (
    <>
      <ListItem>
        <Typography variant="h5">Accounts</Typography>
        <Tooltip title="Pending" placement="top">
          <IconButton size="small" onClick={() => setViewPending(!viewPending)}>
            {viewPending ? <WatchLater /> : <WatchLaterOutlined />}
          </IconButton>
        </Tooltip>
      </ListItem>
      {accounts.map((account) => {
        const balance = viewPending ? account.pendingBalance : account.balance;
        const balanceFormatted = currencyFormatter.format(balance);
        return (
          <ListItem
            key={account.accountID}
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
      })}
      {accounts.length === 0 && (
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
