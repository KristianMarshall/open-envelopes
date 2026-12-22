// What the sign-in screen shows after the last person deleted their account
// and the budget with it (docs/features/account-deletion.md): nobody can sign
// in or register until whoever runs the server sets a new SETUP_CODE.
import { Typography } from "@mui/material";

export default function BudgetDeleted() {
  return (
    <>
      <Typography component="h1" variant="h5" gutterBottom>
        This budget was deleted
      </Typography>
      <Typography gutterBottom>
        The last person in the household deleted their account, and the budget with it. The
        server's backups are deleted 30 days after that.
      </Typography>
      <Typography sx={{ color: "text.secondary" }}>
        To start a new budget here, whoever runs this server sets a new setup code (SETUP_CODE)
        and restarts it.
      </Typography>
    </>
  );
}
