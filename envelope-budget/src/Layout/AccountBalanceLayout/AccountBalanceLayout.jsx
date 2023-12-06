import { Grid, List, ListItem, ListItemText, Typography } from "@mui/material";
import { Outlet, useLoaderData } from "react-router-dom";
import { currencyFormatter } from "../../utils/common";

export default function AccountBalanceLayout() {
  const { accounts } = useLoaderData();

  return (
    <Grid container spacing={2}>
      {/* 
      <Grid item xs={12}>
        <Typography variant="h3">Testing</Typography>
      </Grid> 
      */}
      <Grid item xs={12} md={2.5}>
        {/*TODO: turn into a component */}
        <Typography variant="h6">Accounts</Typography>
        <List dense>
          {accounts.map((account) => {
            const balance = currencyFormatter.format(account.balance);
            return (
              <ListItem
                key={account.accountID}
                disableGutters
                secondaryAction={
                  <ListItemText
                    primary={balance}
                    primaryTypographyProps={{
                      color:
                        account.balance > 0
                          ? "success.light"
                          : account.balance < 0 && "error.light",
                    }}
                  />
                }
              >
                <ListItemText primary={account.accountName} />
              </ListItem>
            );
          })}
        </List>
      </Grid>
      <Grid item xs={12} md={9.5}>
        <Outlet />
      </Grid>
    </Grid>
  );
}
