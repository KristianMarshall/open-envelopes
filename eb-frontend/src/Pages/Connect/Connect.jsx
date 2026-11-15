import { useEffect, useRef, useState } from "react";
import { useLoaderData, useParams } from "react-router";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Paper,
  Stack,
  Typography,
} from "@mui/material";
import { fetchWrapper } from "../../utils/api";

// The consent screen of the MCP server's OAuth flow: an agent (Claude Code,
// ...) sent the browser here to ask for access to the budget. Allow and Deny
// are answered by the backend with the address to continue at, which ends at
// the agent's own redirect URI.
export default function Connect() {
  const { uid } = useParams();
  const { clientName, scopes, redirectTo, expired } = useLoaderData();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const continuedRef = useRef(false);

  // The sign-in step was answered by the session: carry on at the provider,
  // which sends the browser back here for consent
  // (once: the provider's resume URL works a single time, and development
  // builds run effects twice)
  useEffect(() => {
    if (redirectTo && !continuedRef.current) {
      continuedRef.current = true;
      window.location.assign(redirectTo);
    }
  }, [redirectTo]);

  async function answer(action) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetchWrapper({
        method: "POST",
        url: `oauth/interaction/${uid}/${action}`,
      });
      window.location.assign(response.redirectTo);
    } catch (answerError) {
      setError(answerError.message);
      setBusy(false);
    }
  }

  if (redirectTo)
    return (
      <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}>
        <CircularProgress aria-label="Continuing" />
      </Box>
    );

  if (expired)
    return (
      <Alert severity="warning" sx={{ maxWidth: "32rem", mx: "auto" }}>
        This request has expired. Start again from the app that asked.
      </Alert>
    );

  const canChange = scopes.includes("budget:write");

  return (
    <Paper sx={{ maxWidth: "32rem", mx: "auto", p: 3 }}>
      <Stack spacing={2}>
        <Typography variant="h5" component="h1">
          {clientName} wants to {canChange ? "read and change" : "read"} your
          budget
        </Typography>
        <Typography sx={{ color: "text.secondary" }}>
          {canChange
            ? "It will be able to look up your transactions, envelopes and accounts, and to change them."
            : "It will be able to look up your transactions, envelopes and accounts, but not change anything."}{" "}
          You can remove its access later in Settings, under Connected apps.
        </Typography>
        {error && <Alert severity="error">{error}</Alert>}
        <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
          <Button disabled={busy} onClick={() => answer("abort")}>
            Deny
          </Button>
          <Button
            variant="contained"
            disabled={busy}
            onClick={() => answer("confirm")}
          >
            Allow
          </Button>
        </Stack>
      </Stack>
    </Paper>
  );
}
