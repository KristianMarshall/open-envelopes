// A "make a passkey" screen with its steps spelled out: the first account's
// registration (Login.jsx, with a name field) and the invite and reset links
// (Pages/PasskeyLink, for a name the link already holds). `onCreate(name)`
// runs the ceremony; its errors show here.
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
 * @param {boolean} [props.askName] - Step 1 is a field for the email or username
 * @param {string} [props.lastStep] - What happens after the passkey is made
 * @param {React.ReactNode} [props.children] - Shown above the button (warnings)
 * @param {(name?: string) => Promise} props.onCreate
 */
export default function PasskeySetup({ title, intro, askName, lastStep, children, onCreate }) {
  const [name, setName] = useState("");
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (askName && !name.trim()) return setError("Enter an email or username.");
    setError(null);
    setIsSubmitting(true);
    try {
      await onCreate(askName ? name.trim() : undefined);
    } catch (createError) {
      setError(passkeyErrorText(createError));
    } finally {
      setIsSubmitting(false);
    }
  };

  const steps = [
    ...(askName ? [{ title: "Choose an email or username", field: true }] : []),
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
              secondary={
                step.field ? (
                  <TextField
                    fullWidth
                    size="small"
                    label="Email or username"
                    name="username"
                    id="username"
                    autoComplete="username"
                    autoFocus
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    sx={{ mt: 1 }}
                  />
                ) : (
                  step.text
                )
              }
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
        autoFocus={!askName}
      >
        Create passkey
      </Button>
    </Box>
  );
}
