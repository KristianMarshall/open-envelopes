import { useLoaderData } from "react-router-dom";
import { currencyFormatter } from "../../utils/common";
import { List, ListItem, ListItemText, Typography } from "@mui/material";
import Grid from "@mui/material/Unstable_Grid2";

export default function Testing() {
  const { testing } = useLoaderData();

  return (
    <Grid container spacing={2}>
      <Grid item xs={12}>
        <Typography variant="h3">Testing</Typography>
      </Grid>
      <Grid item xs={12} md={2.5}>
        <Typography variant="h6">Accounts</Typography>
        <List dense>
          {testing.map((account) => (
            <ListItem
              key={account.accountID}
              disableGutters
              secondaryAction={
                <ListItemText
                  primary={currencyFormatter.format(account.balance)}
                  primaryTypographyProps={{
                    color: "success.main",
                  }}
                />
              }
            >
              <ListItemText primary={account.accountName} />
            </ListItem>
          ))}
        </List>
      </Grid>
      <Grid item xs={12} md={9.5}>
        <Typography variant="h5">Testing</Typography>

        <p>
          The quick brown fox jumped over the lazy dog. The quick brown fox
          jumped over the lazy dog. The quick brown fox jumped over the lazy
          dog.The quick brown fox jumped over the lazy dog. The quick brown fox
          jumped over the lazy dog. The quick brown fox jumped over the lazy
          dog.The quick brown fox jumped over the lazy dog.
        </p>
      </Grid>
    </Grid>
  );
}
