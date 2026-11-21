// Settings > Users: the household sharing this budget. Anyone signed in can
// invite someone, make a reset link for someone who lost their passkey,
// cancel an open link, or remove someone else (not themselves). Links are
// made and shown by UserLinkDialog. Nothing here is undoable: a removed
// user's passkeys can't be brought back.
import { useState } from "react";
import { useLoaderData, useRevalidator } from "react-router";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  Stack,
  Typography,
} from "@mui/material";
import { PersonAdd } from "@mui/icons-material";
import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import UserLinkDialog from "./UserLinkDialog";
import { userDetails } from "./userText";

const dateTime = (iso) => DateTime.fromISO(iso).toLocaleString(DateTime.DATETIME_MED);

// One row: the text, and its buttons beside it (below it on a narrow screen)
function Row({ primary, secondary, children }) {
  return (
    <Box
      component="li"
      sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1, py: 1 }}
    >
      <Box sx={{ flex: "1 1 16rem", minWidth: 0 }}>
        <Typography sx={{ overflowWrap: "anywhere" }}>{primary}</Typography>
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          {secondary}
        </Typography>
      </Box>
      <Box sx={{ display: "flex", gap: 1 }}>{children}</Box>
    </Box>
  );
}

const List = ({ label, children }) => (
  <Box component="ul" aria-label={label} sx={{ listStyle: "none", m: 0, p: 0 }}>
    {children}
  </Box>
);

export function UserSettings() {
  const { users, links } = useLoaderData();
  const revalidator = useRevalidator();
  const [error, setError] = useState(null);
  // { kind: "invite" } or { kind: "reset", user }
  const [linkDialog, setLinkDialog] = useState(null);
  const [removing, setRemoving] = useState(null);

  const run = async (request) => {
    setError(null);
    try {
      await request();
      await revalidator.revalidate();
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const createLink = async (email) => {
    const link =
      linkDialog.kind === "invite"
        ? await fetchWrapper({ method: "POST", url: "users/invites", body: { userEmail: email } })
        : await fetchWrapper({ method: "POST", url: `users/${linkDialog.user.userID}/reset` });
    revalidator.revalidate(); // the open links
    return link;
  };

  const remove = async () => {
    const user = removing;
    setRemoving(null);
    await run(() => fetchWrapper({ method: "DELETE", url: `users/${user.userID}` }));
  };

  return (
    <Stack spacing={2} sx={{ maxWidth: "48rem" }}>
      <Typography variant="h5" component="h2">
        Users
      </Typography>
      <Typography sx={{ color: "text.secondary" }}>
        Everyone here shares this one budget. Anyone signed in can invite people, make a reset
        link for someone who lost their passkey, or remove someone.
      </Typography>
      {error && <Alert severity="error">{error}</Alert>}
      <Box>
        <Button variant="contained" startIcon={<PersonAdd />} onClick={() => setLinkDialog({ kind: "invite" })}>
          Invite someone
        </Button>
      </Box>

      <List label="Household">
        {users.map((user) => (
          <Row
            key={user.userID}
            primary={user.you ? `${user.userEmail} (you)` : user.userEmail}
            secondary={userDetails(user)}
          >
            {!user.you && (
              <>
                <Button
                  aria-label={`Reset link for ${user.userEmail}`}
                  onClick={() => setLinkDialog({ kind: "reset", user })}
                >
                  Reset link
                </Button>
                <Button
                  color="error"
                  aria-label={`Remove ${user.userEmail}`}
                  onClick={() => setRemoving(user)}
                >
                  Remove
                </Button>
              </>
            )}
          </Row>
        ))}
      </List>

      <Divider />
      <Typography variant="h6" component="h3">
        Open links
      </Typography>
      {links.length === 0 ? (
        <Typography sx={{ color: "text.secondary" }}>No open links.</Typography>
      ) : (
        <List label="Open links">
          {links.map((link) => (
            <Row
              key={link.linkID}
              primary={`${link.kind === "invite" ? "Invite" : "Reset link"} for ${link.email}`}
              secondary={`Made by ${link.createdBy}, works until ${dateTime(link.expires)}`}
            >
              <Button
                aria-label={`Cancel the link for ${link.email}`}
                onClick={() => run(() => fetchWrapper({ method: "DELETE", url: `users/links/${link.linkID}` }))}
              >
                Cancel
              </Button>
            </Row>
          ))}
        </List>
      )}

      {linkDialog && (
        <UserLinkDialog
          kind={linkDialog.kind}
          email={linkDialog.user?.userEmail}
          create={createLink}
          onClose={() => setLinkDialog(null)}
        />
      )}
      <Dialog open={Boolean(removing)} onClose={() => setRemoving(null)}>
        <DialogTitle>Remove {removing?.userEmail}?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            They are signed out everywhere and can only come back with a new invite. Their
            passkeys, assistant conversations and notes are deleted. The budget doesn't change.
            This can't be undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRemoving(null)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={remove}>
            Remove
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
