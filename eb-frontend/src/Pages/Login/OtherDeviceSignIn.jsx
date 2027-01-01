// "Sign in with another device", on the device that isn't signed in: a QR code
// and a short code that open /approve (Pages/ApproveSignIn) on one that is, and
// a field for the 6 digits it then shows. Either device can be a phone, a
// tablet or a computer. On the person's own device it then offers a passkey.
import { useEffect, useState } from "react";
import { Alert, Avatar, Box, Button, CircularProgress, Stack, TextField, Typography } from "@mui/material";
import { CheckCircle, Devices } from "@mui/icons-material";
import { QRCodeSVG } from "qrcode.react";
import { fetchWrapper } from "../../utils/api";
import { routes } from "../../Routes/routes";
import { createPasskey, startDeviceSignIn } from "./passkeyCeremonies";
import { passkeyErrorText } from "./passkeyErrorText";
import { rememberSignInName } from "./lastSignInName";

function Heading({ Icon, colour = "primary.main", children }) {
  return (
    <>
      <Avatar sx={{ m: 1, bgcolor: colour }}>
        <Icon />
      </Avatar>
      <Typography component="h1" variant="h5" sx={{ textAlign: "center" }}>
        {children}
      </Typography>
    </>
  );
}

// Signed in: a passkey here means the other device isn't needed next time
function PasskeyOffer({ userEmail, label, onDone }) {
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setError(null);
    setBusy(true);
    try {
      await createPasskey("passkeys", undefined, { credentialName: label });
      onDone();
    } catch (saveError) {
      setError(passkeyErrorText(saveError));
      setBusy(false);
    }
  };

  return (
    <Stack sx={{ alignItems: "center", gap: 2, width: "100%" }}>
      <Heading Icon={CheckCircle} colour="success.main">
        You&apos;re signed in
      </Heading>
      <Typography sx={{ textAlign: "center", overflowWrap: "anywhere" }}>
        Hi {userEmail}! Sign in right here next time? This device can sign you in with its own PIN,
        fingerprint or face.
      </Typography>
      {error && <Alert severity="error">{error}</Alert>}
      <Button fullWidth variant="contained" size="large" autoFocus disabled={busy} onClick={save}>
        Set it up
      </Button>
      <Button fullWidth variant="outlined" size="large" onClick={onDone}>
        Not now
      </Button>
      <Typography variant="body2" sx={{ color: "text.secondary", textAlign: "center" }}>
        You can set it up later in Settings &gt; Users and passkeys.
      </Typography>
    </Stack>
  );
}

export default function OtherDeviceSignIn({ onBack, onSignedIn }) {
  // Another round starts a new request, once this one is over
  const [round, setRound] = useState(0);
  const [request, setRequest] = useState(null);
  const [tooOld, setTooOld] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [signedIn, setSignedIn] = useState(null);

  useEffect(() => {
    let ignore = false;
    let timer;
    startDeviceSignIn().then(
      (answer) => {
        if (ignore) return;
        setRequest(answer);
        // An approved request lives on for its 6 digits, so the field stays
        timer = setTimeout(() => setTooOld(true), answer.expiresIn);
      },
      (startError) => !ignore && setError(passkeyErrorText(startError)),
    );
    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [round]);

  const startAgain = () => {
    setRequest(null);
    setTooOld(false);
    setCode("");
    setRound((count) => count + 1);
  };

  const finish = async (event) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(code.replace(/\s/g, ""))) return setError("Type the 6 digits your other device shows.");
    setError(null);
    setBusy(true);
    try {
      const answer = await fetchWrapper({ method: "POST", url: "device-sign-in/finish", body: { code } });
      // Somebody else's device keeps no trace of who was here
      if (answer.justOnce) return onSignedIn();
      rememberSignInName(answer.userEmail);
      setSignedIn(answer);
    } catch (finishError) {
      setError(finishError.message);
      // The request is over: 400 is a wrong code, or one typed too early
      if (finishError.status === 404 || finishError.status === 410) startAgain();
    } finally {
      setBusy(false);
    }
  };

  if (signedIn) return <PasskeyOffer {...signedIn} onDone={onSignedIn} />;

  return (
    <Stack component="form" onSubmit={finish} noValidate sx={{ alignItems: "center", gap: 2, width: "100%" }}>
      <Heading Icon={Devices}>Sign in with another device</Heading>
      <Typography sx={{ textAlign: "center" }}>
        Scan this with a phone or tablet where you&apos;re signed in, then follow the steps there.
      </Typography>
      {/* White in dark mode too, or cameras can't read it */}
      <Box
        sx={{
          width: 200,
          height: 200,
          p: 2,
          display: "grid",
          placeItems: "center",
          bgcolor: "#fff",
          border: 1,
          borderColor: "divider",
          borderRadius: 2,
        }}
      >
        {tooOld ? (
          <Button variant="contained" onClick={startAgain}>
            Show a new one
          </Button>
        ) : request ? (
          <QRCodeSVG
            value={`${window.location.origin}${routes.approve}#${request.id}`}
            size={168}
            title="QR code to scan with your other device"
          />
        ) : (
          !error && <CircularProgress aria-label="Loading" />
        )}
      </Box>
      {request && !tooOld && (
        <Typography variant="body2" sx={{ color: "text.secondary", textAlign: "center" }}>
          No camera on it? There, open Settings &gt; Users and passkeys &gt; Sign in another device, and
          enter <strong>{request.shortCode}</strong>.
        </Typography>
      )}
      <TextField
        fullWidth
        label="Code from your other device"
        placeholder="6 digits"
        name="deviceCode"
        autoComplete="off"
        value={code}
        onChange={(event) => setCode(event.target.value)}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { inputMode: "numeric", maxLength: 7 } }}
      />
      {error && (
        <Alert severity="error" sx={{ width: "100%" }}>
          {error}
        </Alert>
      )}
      <Button fullWidth type="submit" variant="contained" size="large" disabled={busy}>
        Sign in
      </Button>
      <Button onClick={onBack}>Back</Button>
    </Stack>
  );
}
