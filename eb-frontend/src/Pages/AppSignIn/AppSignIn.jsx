// The /app-sign-in page of the store app (utils/storeApp.js), in two
// places. In the phone's browser (?challenge=...) it signs in with a passkey
// and hands the app a one-time code. In the app's web view
// (#code=...&verifier=...) it trades that code for the web view's session.
// Outside MainLayout, so no loaders run and no sign-in dialog opens over it.
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { Alert, Box, Button, CircularProgress, Link, Paper, ThemeProvider, Typography } from "@mui/material";
import appTheme from "../../Theme/MainTheme";
import AppCssBaseline from "../../Theme/AppCssBaseline";
import { fetchWrapper } from "../../utils/api";
import { STORE_APP_SIGNED_IN } from "../../utils/storeApp";
import SignInScreen from "../Login/SignInScreen";

const Heading = () => (
  <Typography component="h1" variant="h5" sx={{ textAlign: "center" }}>
    Sign in to the app
  </Typography>
);

function InBrowser({ challenge }) {
  const [appLink, setAppLink] = useState(null);
  const [error, setError] = useState(null);

  const handToApp = async () => {
    try {
      const { code } = await fetchWrapper({ method: "POST", url: "app-sign-in/code", body: { challenge } });
      const link = `${STORE_APP_SIGNED_IN}?code=${code}`;
      setAppLink(link);
      window.location.assign(link);
    } catch (codeError) {
      setError(codeError.message);
    }
  };

  if (error)
    return (
      <>
        <Heading />
        <Alert severity="error">{error}</Alert>
      </>
    );
  // The browser may want a tap before it opens another app
  if (appLink)
    return (
      <>
        <Heading />
        <Button variant="contained" size="large" href={appLink}>
          Return to the app
        </Button>
      </>
    );
  return <SignInScreen heading={<Heading />} ready onSignedIn={handToApp} />;
}

function InWebView({ code, verifier }) {
  const navigate = useNavigate();
  const [error, setError] = useState(null);
  // The code works once, and development runs effects twice
  const sentRef = useRef(false);

  useEffect(() => {
    if (sentRef.current) return;
    sentRef.current = true;
    fetchWrapper({ method: "POST", url: "app-sign-in/session", body: { code, verifier } }).then(
      () => navigate("/", { replace: true }),
      (sessionError) => setError(sessionError.message),
    );
  }, [code, verifier, navigate]);

  if (!error)
    return (
      <>
        <Heading />
        <CircularProgress sx={{ alignSelf: "center" }} aria-label="Signing in" />
      </>
    );
  return (
    <>
      <Heading />
      <Alert severity="error">{error}</Alert>
      <Link href="/login">Back to sign in</Link>
    </>
  );
}

export default function AppSignIn() {
  const { search, hash } = useLocation();
  const challenge = new URLSearchParams(search).get("challenge");
  const handed = new URLSearchParams(hash.slice(1));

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
            gap: 2,
          }}
        >
          {challenge ? (
            <InBrowser challenge={challenge} />
          ) : (
            <InWebView code={handed.get("code")} verifier={handed.get("verifier")} />
          )}
        </Paper>
      </Box>
    </ThemeProvider>
  );
}
