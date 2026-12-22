// Delete my account, the end of Settings > Users
// (docs/features/account-deletion.md). With others in the household only the
// signed-in user's account goes; the last person's takes the whole budget
// with it, so the dialog says which it is before asking for a passkey. The
// server refuses when that changed meanwhile (someone joined or left).
// Afterwards the app starts over at the sign-in screen. Passkeys don't work in
// the store app's web view, which opens this page in the browser. Not undoable.
import { useState } from "react";
import { Link, useRevalidator } from "react-router";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Typography,
} from "@mui/material";
import { deleteInstallCopies, heldCopies, copiesSupported } from "../../Backups/deviceCopies";
import { routes } from "../../Routes/routes";
import { STORE_APP_PASSKEYS, inStoreApp } from "../../utils/storeApp";
import { confirmWithPasskey, signalAcceptedPasskeys } from "../Login/passkeyCeremonies";
import { passkeyErrorText } from "../Login/passkeyErrorText";
import { forgetSignInName } from "../Login/lastSignInName";

// This device's encrypted backup copies of this budget; the account is gone
// already, so a browser that refuses doesn't stop anything
async function deleteThisDevicesCopies() {
  if (!copiesSupported()) return;
  const { currentInstallID } = await heldCopies();
  if (currentInstallID) await deleteInstallCopies(currentInstallID);
}

/** @param {{ isLastUser: boolean }} props - Nobody else is in the household */
export function DeleteAccount({ isLastUser }) {
  const revalidator = useRevalidator();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const deleteAccount = async () => {
    setError(null);
    setBusy(true);
    try {
      signalAcceptedPasskeys(await confirmWithPasskey("user/delete", { deleteBudget: isLastUser }));
    } catch (deleteError) {
      setError(passkeyErrorText(deleteError));
      setBusy(false);
      revalidator.revalidate(); // who is in the household may have changed
      return;
    }
    forgetSignInName();
    await deleteThisDevicesCopies().catch(() => {});
    window.location.replace("/login");
  };

  return (
    <>
      <Typography variant="h6" component="h3">
        Delete your account
      </Typography>
      <Typography sx={{ color: "text.secondary" }}>
        {isLastUser
          ? "You are the only one here, so deleting your account deletes the whole budget too."
          : "The budget stays with the rest of your household."}
      </Typography>
      {inStoreApp() && (
        <Typography>
          This needs your passkey, which works only in your phone's browser. Choose Delete my
          account again at the end of the page that opens there.
        </Typography>
      )}
      <Box>
        {inStoreApp() ? (
          <Button color="error" variant="outlined" href={STORE_APP_PASSKEYS}>
            Delete my account in your browser
          </Button>
        ) : (
          <Button color="error" variant="outlined" onClick={() => setOpen(true)}>
            Delete my account
          </Button>
        )}
      </Box>

      <Dialog open={open} onClose={() => !busy && setOpen(false)}>
        <DialogTitle>{isLastUser ? "Delete your account and the whole budget?" : "Delete your account?"}</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {error && <Alert severity="error">{error}</Alert>}
          {isLastUser ? (
            <>
              <DialogContentText>
                Nobody else shares this budget, so everything in it is deleted: accounts,
                transactions, envelopes, net worth, portfolio and settings. This can't be undone
                from the app.
              </DialogContentText>
              <DialogContentText>
                The server's backups are deleted 30 days later. To keep the budget, save a backup
                to a file first.
              </DialogContentText>
              <Box>
                <Button component={Link} nativeButton={false} to={`/${routes.settings}/backups`}>
                  Go to Backups
                </Button>
              </Box>
            </>
          ) : (
            <>
              <DialogContentText>
                Your passkeys, assistant conversations, the notes you wrote (the household's too),
                connected apps and open invites are deleted, and you are signed out everywhere.
                The budget stays, with the transactions you entered. This can't be undone.
              </DialogContentText>
              <DialogContentText>
                The server's older backups hold your account until they expire, after up to 13
                months.
              </DialogContentText>
            </>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)} disabled={busy}>
            Cancel
          </Button>
          <Button color="error" variant="contained" onClick={deleteAccount} disabled={busy}>
            Confirm with passkey
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
