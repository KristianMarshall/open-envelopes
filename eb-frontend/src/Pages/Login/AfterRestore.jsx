// What the sign-in screen shows first in the tab that just restored a backup
// (Backups/restoreCode.js): sign in as before, or, when the budget was at
// another address, where its passkeys don't work here, pick your name and make
// a new one on the /link page. `people` is the restored household.
import { useState } from "react";
import { useNavigate } from "react-router";
import { Alert, Button, Stack, Typography } from "@mui/material";
import { newPasskeyToken } from "../../Backups/restoreCode";

export default function AfterRestore({ people, onSignIn }) {
  const navigate = useNavigate();
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function pick({ userID }) {
    setError(null);
    setIsSubmitting(true);
    try {
      navigate(`/link#${await newPasskeyToken(userID)}`);
    } catch (pickError) {
      setError(pickError.message);
      setIsSubmitting(false);
    }
  }

  if (!choosing)
    return (
      <Stack spacing={2}>
        <Typography component="h1" variant="h5">
          Your budget is back 🎉
        </Typography>
        <Typography>
          Is it at the same address as before? Then sign in as you always did. Passkeys only work at the
          address they were made at, so at a new address you make a new one.
        </Typography>
        <Button variant="contained" size="large" autoFocus onClick={onSignIn}>
          Sign in with your passkey
        </Button>
        <Button variant="outlined" size="large" onClick={() => setChoosing(true)}>
          I&apos;m at a new address
        </Button>
      </Stack>
    );

  return (
    <Stack spacing={2}>
      <Typography component="h1" variant="h5">
        Who are you?
      </Typography>
      <Typography>
        Pick your name to make a passkey for this address. For everyone else, make a reset link in
        Settings › Users and passkeys once you&apos;re in.
      </Typography>
      {error && <Alert severity="error">{error}</Alert>}
      {people.map((person) => (
        <Button
          key={person.userID}
          variant="outlined"
          size="large"
          disabled={isSubmitting}
          onClick={() => pick(person)}
          sx={{ textTransform: "none", overflowWrap: "anywhere" }}
        >
          {person.userEmail}
        </Button>
      ))}
      <Button disabled={isSubmitting} onClick={() => setChoosing(false)}>
        Back
      </Button>
    </Stack>
  );
}
