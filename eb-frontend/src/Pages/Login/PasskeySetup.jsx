// A "make a passkey" screen with its steps spelled out: the first account's
// registration (Login.jsx, with a name field) and the invite and reset links
// (Pages/PasskeyLink, for a name the link already holds). `onCreate(name, code)`
// runs the ceremony; its errors show here. A fresh install with SETUP_CODE
// set also asks for that code first (`askCode`).
import { useState } from "react";
import {
  Alert,
  Avatar,
  Box,
  Button,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  TextField,
  Typography,
} from "@mui/material";
import { Key } from "@mui/icons-material";
import { passkeyErrorText } from "./passkeyErrorText";

const PASSKEY_STEP = {
  title: "Create a passkey",
  text: "Your device asks for your fingerprint, face or screen lock. There is no password to remember, and next time you sign in the same way.",
};

/**
 * @param {Object} props
 * @param {string} props.title
 * @param {React.ReactNode} props.intro
 * @param {boolean} [props.askCode] - Step 1 is a field for the setup code
 * @param {string} [props.initialCode] - The code from the setup link, filled in
 * @param {boolean} [props.askName] - A step with a field for the email or username
 * @param {string} [props.lastStep] - What happens after the passkey is made
 * @param {React.ReactNode} [props.children] - Shown above the button (warnings)
 * @param {(name?: string, code?: string) => Promise} props.onCreate
 */
export default function PasskeySetup({
  title,
  intro,
  askCode,
  initialCode = "",
  askName,
  lastStep,
  children,
  onCreate,
}) {
  const [code, setCode] = useState(initialCode);
  const [name, setName] = useState("");
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (askCode && !code.trim()) return setError("Enter the setup code.");
    if (askName && !name.trim()) return setError("Enter an email or username.");
    setError(null);
    setIsSubmitting(true);
    try {
      await onCreate(askName ? name.trim() : undefined, askCode ? code.trim() : undefined);
    } catch (createError) {
      setError(passkeyErrorText(createError));
    } finally {
      setIsSubmitting(false);
    }
  };

  const codeField = (
    <TextField
      fullWidth
      size="small"
      label="Setup code"
      name="setupCode"
      autoComplete="off"
      autoFocus={!initialCode}
      value={code}
      onChange={(event) => setCode(event.target.value)}
      helperText="Printed by the setup, and in the .env file as SETUP_CODE."
      sx={{ mt: 1 }}
    />
  );
  const nameField = (
    <TextField
      fullWidth
      size="small"
      label="Email or username"
      name="username"
      id="username"
      autoComplete="username"
      autoFocus={!askCode || Boolean(initialCode)}
      value={name}
      onChange={(event) => setName(event.target.value)}
      sx={{ mt: 1 }}
    />
  );
  const steps = [
    ...(askCode ? [{ title: "Enter the setup code", field: codeField }] : []),
    ...(askName ? [{ title: "Choose an email or username", field: nameField }] : []),
    PASSKEY_STEP,
    { title: "Start budgeting", text: lastStep },
  ];

  return (
    <Box
      component="form"
      onSubmit={handleSubmit}
      noValidate
      sx={{ display: "flex", flexDirection: "column", gap: 2, width: "100%" }}
    >
      <Typography component="h1" variant="h5">
        {title}
      </Typography>
      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        {intro}
      </Typography>
      <List disablePadding>
        {steps.map((step, index) => (
          <ListItem key={step.title} disableGutters sx={{ alignItems: "flex-start" }}>
            <ListItemAvatar sx={{ minWidth: 44 }}>
              <Avatar sx={{ width: 28, height: 28, fontSize: "0.9rem", bgcolor: "primary.main" }}>
                {index + 1}
              </Avatar>
            </ListItemAvatar>
            <ListItemText
              sx={{ my: 0.25 }}
              primary={step.title}
              secondary={step.field ?? step.text}
              slotProps={{ secondary: { component: "div" } }}
            />
          </ListItem>
        ))}
      </List>
      {children}
      {error && <Alert severity="error">{error}</Alert>}
      <Button
        type="submit"
        variant="contained"
        size="large"
        startIcon={<Key />}
        disabled={isSubmitting}
        autoFocus={!askName && !askCode}
      >
        Create passkey
      </Button>
    </Box>
  );
}
