// The /link page: an invite or reset link from Settings > Users opens here.
// The token is the URL's fragment (/link#<token>), which browsers never send
// to a server; the page takes it out of the address bar, asks the backend
// what the link is for, and lets the person make their passkey. Outside
// MainLayout, so no loaders run and no sign-in dialog opens over it.
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import {
  Alert,
  Box,
  CircularProgress,
  Link,
  Paper,
  ThemeProvider,
  Typography,
} from "@mui/material";
import appTheme from "../../Theme/MainTheme";
import { fetchWrapper } from "../../utils/api";
import { forgetRestoreCode } from "../../Backups/restoreCode";
import PasskeySetup from "../Login/PasskeySetup";
import { createPasskey } from "../Login/passkeyCeremonies";
import { rememberSignInName } from "../Login/lastSignInName";
import AppCssBaseline from "../../Theme/AppCssBaseline";

const PROBLEMS = {
  linkUsed: "This link was already used.",
  linkExpired: "This link has expired.",
  linkInvalid: "This link isn't valid.",
};

function LinkScreen({ token }) {
  const navigate = useNavigate();
  const [info, setInfo] = useState(null);
  const [problem, setProblem] = useState(null);

  useEffect(() => {
    let ignore = false;
    fetchWrapper({ method: "POST", url: "link/info", body: { token } }).then(
      (answer) => !ignore && setInfo(answer),
      (error) => !ignore && setProblem(PROBLEMS[error.errorCode] ?? error.message),
    );
    return () => {
      ignore = true;
    };
  }, [token]);

  const create = async () => {
    const answer = await createPasskey("link/passkey", { token });
    rememberSignInName(answer.userEmail);
    forgetRestoreCode();
    navigate("/");
  };

  if (problem)
    return (
      <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <Typography component="h1" variant="h5">
          {problem}
        </Typography>
        <Typography>Ask someone in your household for a new one.</Typography>
        <Link href="/login">Sign in instead</Link>
      </Box>
    );
  if (!info) return <CircularProgress sx={{ alignSelf: "center" }} aria-label="Loading" />;

  const signedInAs = info.signedInAs && info.signedInAs !== info.email && (
    <Alert severity="info">
      You're signed in as {info.signedInAs}; continuing signs you in as {info.email}.
    </Alert>
  );
  return info.kind === "invite" ? (
    <PasskeySetup
      title="Join the household's budget"
      intro={`${info.createdBy} invited you. Make your own account as ${info.email} to join.`}
      lastStep="The shared budget opens, signed in as you."
      onCreate={create}
    >
      {signedInAs}
    </PasskeySetup>
  ) : (
    <PasskeySetup
      title={`A new passkey for ${info.email}`}
      intro={
        // Your own: after a restore, or from the server's script
        info.createdBy === info.email
          ? "It works at this address, and signs you in from now on."
          : `${info.createdBy} made this reset link for you.`
      }
      lastStep="The budget opens, signed in on this device."
      onCreate={create}
    >
      <Alert severity="warning">
        Your old passkeys stop working once the new one is saved, you are signed out on
        your other devices, and connected apps (Claude Code, ...) must connect again.
      </Alert>
      {signedInAs}
    </PasskeySetup>
  );
}

export default function PasskeyLink() {
  const location = useLocation();
  const navigate = useNavigate();
  // Read once, then taken out of the address bar (and so out of history)
  const [token] = useState(() => location.hash.slice(1));
  useEffect(() => {
    if (location.hash) navigate({ pathname: location.pathname }, { replace: true });
  }, [location, navigate]);

  return (
    <ThemeProvider theme={appTheme} noSsr>
      <AppCssBaseline />
      <Box sx={{ minHeight: "100vh", display: "grid", placeItems: "center", p: 2 }}>
        <Paper
          elevation={6}
          sx={{
            width: "min(28rem, 100%)",
            p: { xs: 3, sm: 4 },
            borderRadius: 4,
            display: "flex",
            flexDirection: "column",
          }}
        >
          <LinkScreen token={token} />
        </Paper>
      </Box>
    </ThemeProvider>
  );
}
