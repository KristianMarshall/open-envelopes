// The /approve page, on the device that is signed in: another device asks to
// be signed in ("Sign in with another device", Login/OtherDeviceSignIn.jsx),
// by its QR code or its short code (Settings > Users). It shows who asks, says
// yes with a passkey, and shows the 6 digits to type there. The request's ID
// is the URL's fragment, taken out of the address bar like a link's token
// (PasskeyLink.jsx). Outside MainLayout, so no sign-in dialog opens over it:
// the passkey is the sign-in.
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import {
  Alert,
  Avatar,
  Box,
  Button,
  CircularProgress,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Paper,
  ThemeProvider,
  Typography,
} from "@mui/material";
import { Block, CheckCircle, Computer, Devices, Schedule, Smartphone, Tablet, WarningAmber, Wifi } from "@mui/icons-material";
import appTheme from "../../Theme/MainTheme";
import AppCssBaseline from "../../Theme/AppCssBaseline";
import { fetchWrapper } from "../../utils/api";
import { routes } from "../../Routes/routes";
import { confirmWithPasskey } from "../Login/passkeyCeremonies";
import { passkeyErrorText } from "../Login/passkeyErrorText";

const POLL_MS = 2000;
const DEVICE_ICONS = { phone: Smartphone, tablet: Tablet, computer: Computer };

const CONNECTIONS = {
  same: { Icon: Wifi, colour: "success.main", text: "Same internet connection as this device" },
  different: {
    Icon: WarningAmber,
    colour: "warning.main",
    text: "A different internet connection from this device",
    detail: "Normal if one of them is on mobile data",
  },
  unknown: {
    Icon: WarningAmber,
    colour: "warning.main",
    text: "Can't tell if it's on the same internet connection as this device",
  },
};

function Heading({ Icon, colour = "primary.main", children }) {
  return (
    <>
      <Avatar sx={{ m: 1, bgcolor: colour, alignSelf: "center" }}>
        <Icon />
      </Avatar>
      <Typography component="h1" variant="h5" sx={{ textAlign: "center", overflowWrap: "anywhere" }}>
        {children}
      </Typography>
    </>
  );
}

function Fact({ Icon, colour = "text.secondary", text, detail }) {
  return (
    <ListItem disableGutters sx={{ py: 0.5 }}>
      <ListItemIcon sx={{ minWidth: 44, color: colour }}>
        <Icon />
      </ListItemIcon>
      <ListItemText primary={text} secondary={detail} />
    </ListItem>
  );
}

const Small = ({ children }) => (
  <Typography variant="body2" sx={{ color: "text.secondary", textAlign: "center" }}>
    {children}
  </Typography>
);

function Choice({ Icon, title, text, ...button }) {
  return (
    <Button
      variant="outlined"
      size="large"
      startIcon={<Icon />}
      sx={{ justifyContent: "flex-start", textAlign: "left", textTransform: "none", py: 1.25, gap: 1 }}
      {...button}
    >
      <Box>
        <Typography sx={{ fontWeight: 600 }}>{title}</Typography>
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          {text}
        </Typography>
      </Box>
    </Button>
  );
}

// Everything that ends here: refused, expired, signed out again
function Ending({ Icon = Block, colour = "text.secondary", title, children }) {
  return (
    <>
      <Heading Icon={Icon} colour={colour}>
        {title}
      </Heading>
      {children && <Typography sx={{ textAlign: "center" }}>{children}</Typography>}
      <Button variant="contained" size="large" href={routes.root}>
        Open the budget
      </Button>
    </>
  );
}

function Question({ id, asked, onCode, onStop }) {
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const { device, connection, signedInAs } = asked;
  const DeviceIcon = DEVICE_ICONS[device.kind];

  const approve = async (justOnce) => {
    setError(null);
    setBusy(true);
    try {
      onCode((await confirmWithPasskey("device-sign-in/approve", undefined, { id, justOnce })).code);
    } catch (approveError) {
      setError(passkeyErrorText(approveError));
      setBusy(false);
    }
  };

  return (
    <>
      <Heading Icon={DeviceIcon}>
        {signedInAs ? `Sign in another device as ${signedInAs}?` : "Sign in another device?"}
      </Heading>
      <List disablePadding>
        <Fact Icon={DeviceIcon} text={device.label} detail="Asked in the last few minutes" />
        <Fact
          Icon={CONNECTIONS[connection].Icon}
          colour={CONNECTIONS[connection].colour}
          text={CONNECTIONS[connection].text}
          detail={CONNECTIONS[connection].detail}
        />
      </List>
      {connection === "same" ? (
        <Alert severity="warning">Only go on if you just opened this budget on a device in front of you.</Alert>
      ) : (
        <Alert severity="error">
          Did someone send you this, or ask you to do it? Then stop. It would sign them in to your budget.
        </Alert>
      )}
      {error && <Alert severity="error">{error}</Alert>}
      <Choice
        Icon={DeviceIcon}
        title="It's my device"
        text="It stays signed in, like this one"
        disabled={busy}
        onClick={() => approve(false)}
      />
      <Choice
        Icon={Schedule}
        title="Just this once"
        text="It's signed out after 12 hours"
        disabled={busy}
        onClick={() => approve(true)}
      />
      <Button variant="contained" color="error" size="large" onClick={onStop}>
        Not me, stop
      </Button>
      <Small>Next, you confirm with your fingerprint, face or screen lock.</Small>
    </>
  );
}

// Asks every two seconds whether the code was typed; a request that is gone
// (404) ran out of time or of tries
function Code({ id, code, onUsed, onGone, onStop }) {
  useEffect(() => {
    const timer = setInterval(() => {
      fetchWrapper({ url: `devices/requests/${id}` }).then(
        ({ status, deviceID }) => status === "used" && onUsed(deviceID),
        (error) => error.status === 404 && onGone(),
      );
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [id, onUsed, onGone]);

  return (
    <>
      <Heading Icon={Devices}>Type this on the other device</Heading>
      <Typography
        sx={{ fontSize: "3.25rem", fontWeight: 700, letterSpacing: 4, textAlign: "center", fontVariantNumeric: "tabular-nums" }}
      >
        {code.slice(0, 3)} {code.slice(3)}
      </Typography>
      <Small>Works once, for 2 minutes, and only on the device that&apos;s asking.</Small>
      <Alert severity="warning">
        Don&apos;t read it out or send it to anyone. Nobody from Open Envelopes will ever ask for it.
      </Alert>
      <Button variant="outlined" color="error" size="large" onClick={onStop}>
        Stop
      </Button>
    </>
  );
}

function SignedIn({ device, deviceID, onSignedOut }) {
  const [error, setError] = useState(null);
  const signOut = async () => {
    setError(null);
    try {
      await fetchWrapper({ method: "DELETE", url: `devices/${deviceID}` });
      onSignedOut();
    } catch (signOutError) {
      setError(signOutError.message);
    }
  };
  return (
    <>
      <Heading Icon={CheckCircle} colour="success.main">
        The other device is signed in
      </Heading>
      <List disablePadding>
        <Fact Icon={DEVICE_ICONS[device.kind]} text={device.label} detail="Signed in just now" />
      </List>
      {error && <Alert severity="error">{error}</Alert>}
      <Button variant="contained" size="large" href={routes.root}>
        Done
      </Button>
      <Button variant="outlined" color="error" size="large" onClick={signOut}>
        Not me, sign it out
      </Button>
      <Small>You can also sign it out later in Settings &gt; Users and passkeys.</Small>
    </>
  );
}

function Request({ id }) {
  const [asked, setAsked] = useState(null);
  const [problem, setProblem] = useState(null);
  const [code, setCode] = useState(null);
  const [deviceID, setDeviceID] = useState(null);
  // "refused", "gone" or "signedOut"
  const [ending, setEnding] = useState(null);
  const [onGone] = useState(() => () => setEnding("gone"));

  useEffect(() => {
    let ignore = false;
    fetchWrapper({ method: "POST", url: "device-sign-in/look", body: { id } }).then(
      (answer) => !ignore && setAsked(answer),
      (error) => !ignore && setProblem(error.message),
    );
    return () => {
      ignore = true;
    };
  }, [id]);

  const stop = async () => {
    try {
      await fetchWrapper({ method: "POST", url: "device-sign-in/refuse", body: { id } });
      setEnding("refused");
    } catch (error) {
      // Expired is as good as refused; otherwise it may still go through
      if (error.status === 404) setEnding("refused");
      else setProblem(error.message);
    }
  };

  if (problem) return <Ending title="This can't go on">{problem}</Ending>;
  if (ending === "refused")
    return (
      <Ending title="Stopped">
        The other device wasn&apos;t signed in. If you didn&apos;t start this yourself, there is nothing else to do.
      </Ending>
    );
  if (ending === "gone")
    return (
      <Ending title="That code has ended">
        Its 2 minutes are over, or it was typed wrong too often. Start again on the other device.
      </Ending>
    );
  if (ending === "signedOut")
    return (
      <Ending Icon={CheckCircle} colour="success.main" title="Signed out">
        The other device can&apos;t open your budget any more.
      </Ending>
    );
  if (deviceID)
    return <SignedIn device={asked.device} deviceID={deviceID} onSignedOut={() => setEnding("signedOut")} />;
  if (code) return <Code id={id} code={code} onUsed={setDeviceID} onGone={onGone} onStop={stop} />;
  if (asked) return <Question id={id} asked={asked} onCode={setCode} onStop={stop} />;
  return <CircularProgress sx={{ alignSelf: "center" }} aria-label="Loading" />;
}

export default function ApproveSignIn() {
  const location = useLocation();
  const navigate = useNavigate();
  const scanned = location.hash.slice(1);
  // Kept once it has left the address bar. A second scan while the page is
  // open only changes the fragment, and starts over with the new one
  const [id, setID] = useState(scanned);
  if (scanned && scanned !== id) setID(scanned);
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
            gap: 2,
          }}
        >
          <Request key={id} id={id} />
        </Paper>
      </Box>
    </ThemeProvider>
  );
}
