// Makes an invite or reset link (Settings > Users) and shows it once, with
// Copy: only the token's hash is stored, so it can't be shown again. An
// invite asks for the new person's email or username first; a reset says
// what using the link does.
import { useState } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  TextField,
  useMediaQuery,
} from "@mui/material";
import { DateTime } from "luxon";
import { linkUrl } from "./linkUrl";
import { LIST_VIEW_BREAKPOINT } from "../../Hooks/useListView";

/**
 * @param {Object} props
 * @param {"invite"|"reset"} props.kind
 * @param {string} [props.email] - Whose passkeys a reset replaces
 * @param {(email?: string) => Promise<{ token: string, expires: string }>} props.create
 * @param {() => void} props.onClose
 */
export default function UserLinkDialog({ kind, email, create, onClose }) {
  const fullScreen = useMediaQuery((theme) => theme.breakpoints.down(LIST_VIEW_BREAKPOINT));
  const [name, setName] = useState("");
  const [link, setLink] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const isInvite = kind === "invite";

  const makeLink = async (event) => {
    event.preventDefault();
    if (isInvite && !name.trim()) return setError("Enter their email or username.");
    setError(null);
    setBusy(true);
    try {
      setLink(await create(isInvite ? name.trim() : undefined));
    } catch (createError) {
      setError(createError.message);
    } finally {
      setBusy(false);
    }
  };

  const url = link && linkUrl(link.token);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setError("Couldn't copy: select the link and copy it yourself.");
    }
  };

  const who = isInvite ? name.trim() : email;
  const until = link && DateTime.fromISO(link.expires).toLocaleString(DateTime.DATETIME_MED);

  return (
    <Dialog open onClose={onClose} fullScreen={fullScreen} fullWidth maxWidth="sm">
      <form onSubmit={makeLink} noValidate>
        <DialogTitle>{isInvite ? "Invite someone" : `Reset link for ${email}`}</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {error && <Alert severity="error">{error}</Alert>}
          {!link && isInvite && (
            <>
              <DialogContentText>
                They open the link and create a passkey, and then share this budget with you.
              </DialogContentText>
              <TextField
                label="Their email or username"
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoFocus
                fullWidth
                sx={{ mt: 1 }}
              />
            </>
          )}
          {!link && !isInvite && (
            <DialogContentText>
              For someone who can't sign in any more. Opening the link creates a new passkey for{" "}
              {email}; their old passkeys then stop working, they are signed out on their
              other devices, and their connected apps must connect again.
            </DialogContentText>
          )}
          {link && (
            <>
              <DialogContentText>
                Send this link to {who}. It works once, until {until}. Anyone who has it can{" "}
                {isInvite ? "join your budget" : `sign in as ${email}`}, so send it only to
                them. It is shown only now.
              </DialogContentText>
              <TextField
                label="Link"
                value={url}
                fullWidth
                slotProps={{ htmlInput: { readOnly: true } }}
              />
              {copied && <Alert severity="success">Copied.</Alert>}
            </>
          )}
        </DialogContent>
        <DialogActions>
          {link ? (
            <>
              <Button onClick={copy}>Copy</Button>
              <Button variant="contained" onClick={onClose}>
                Done
              </Button>
            </>
          ) : (
            <>
              <Button onClick={onClose}>Cancel</Button>
              <Button type="submit" variant="contained" disabled={busy}>
                Make link
              </Button>
            </>
          )}
        </DialogActions>
      </form>
    </Dialog>
  );
}
