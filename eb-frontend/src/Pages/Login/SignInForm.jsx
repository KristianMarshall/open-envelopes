// The sign-in screen's form. When it opens (and `ready`, i.e. registration
// is known to be closed) it tries one passkey prompt by itself; a refusal of
// that try is silent and changes nothing on screen. Then the email field
// offers passkeys in its autofill list. The focused button and the email
// path (Continue) start a prompt of their own, which replaces whatever is
// pending (passkeyCeremonies.js). "Sign in with another device" is always
// there: a browser doesn't say whether it has a passkey for this site.
import { useEffect, useEffectEvent, useState } from "react";
import { Alert, Box, Button, Divider, TextField, Typography } from "@mui/material";
import { Devices, Key } from "@mui/icons-material";
import {
  autofillSupported,
  cancelPasskeyRequest,
  signInWithPasskey,
} from "./passkeyCeremonies";
import { passkeyErrorText } from "./passkeyErrorText";
import { lastSignInName, rememberSignInName } from "./lastSignInName";
import ApiError from "../../utils/ApiError";

// Waits for a pick in the field's autofill list. Its failures are quiet (a
// replaced request, a browser without autofill); the button still works.
function startAutofill(onSignedIn, setError) {
  autofillSupported()
    .then((supported) => supported && signInWithPasskey({ autofill: true }))
    .then((userEmail) => userEmail && onSignedIn(userEmail))
    .catch((error) => {
      // Only the server refusing a picked passkey is worth a message
      if (error instanceof ApiError) setError(passkeyErrorText(error));
    });
}

export default function SignInForm({ ready, onSignedIn, onOtherDevice }) {
  const [email, setEmail] = useState(lastSignInName);
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const signedIn = (userEmail) => {
    rememberSignInName(userEmail);
    onSignedIn();
  };

  // The one automatic try each time the screen opens, then autofill. The
  // browser refusing it (no passkey here, a dismissed sheet, no user
  // gesture, no usernameless prompt at all) is not worth a message; the
  // server refusing a picked passkey (an ApiError from fetchWrapper) is.
  const tryOnOpen = useEffectEvent(() => {
    signInWithPasskey().then(signedIn, (tryError) => {
      if (tryError?.name === "AbortError") return; // replaced or closed
      if (tryError instanceof ApiError) setError(passkeyErrorText(tryError));
      startAutofill(signedIn, setError);
    });
  });
  useEffect(() => {
    if (!ready) return;
    tryOnOpen();
    return cancelPasskeyRequest;
  }, [ready]);

  const signIn = async (how) => {
    setError(null);
    setIsSubmitting(true);
    try {
      signedIn(await signInWithPasskey(how));
    } catch (signInError) {
      const message = passkeyErrorText(signInError);
      if (message === null) return; // replaced by a newer request
      setError(message);
      startAutofill(signedIn, setError);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleContinue = (event) => {
    event.preventDefault();
    const name = email.trim();
    if (!name) return setError("Enter your email or username, or use the button above.");
    signIn({ email: name });
  };

  return (
    <Box
      component="form"
      onSubmit={handleContinue}
      noValidate
      sx={{ display: "flex", flexDirection: "column", gap: 2, width: "100%" }}
    >
      {error && <Alert severity="error">{error}</Alert>}
      <Button
        type="button"
        variant="contained"
        size="large"
        startIcon={<Key />}
        autoFocus
        disabled={isSubmitting}
        onClick={() => signIn()}
      >
        Sign in with passkey
      </Button>
      <Button type="button" variant="outlined" size="large" startIcon={<Devices />} onClick={onOtherDevice}>
        Sign in with another device
      </Button>
      <Divider>
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          or use your email or username
        </Typography>
      </Divider>
      <TextField
        fullWidth
        label="Email or username"
        name="username"
        id="username"
        autoComplete="username webauthn"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <Button type="submit" variant="outlined" disabled={isSubmitting}>
        Continue
      </Button>
      <Typography variant="body2" sx={{ color: "text.secondary", textAlign: "center" }}>
        Lost your passkey? Ask someone in your household for a reset link (Settings &gt; Users and passkeys).
      </Typography>
    </Box>
  );
}
