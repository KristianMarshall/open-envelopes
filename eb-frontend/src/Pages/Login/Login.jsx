import { useCallback, useEffect, useMemo, useState } from "react";

import {
  Avatar,
  Button,
  TextField,
  Box,
  Typography,
  Alert,
  Modal,
} from "@mui/material";
import { LockOutlined } from "@mui/icons-material";
import LoginApi from "./assertion-login";
import { useNavigate, useRevalidator } from "react-router";
import Register from "./attestation-register";
import { Stack } from "@mui/system";
import { fetchWrapper } from "../../utils/api";

const style = {
  position: "absolute",
  top: "50%",
  left: "50%",
  transform: "translate(-50%, -50%)",
  minWidth: 300,
  bgcolor: "background.paper",
  borderRadius: "3rem",
  boxShadow: 24,
  p: 4,
};

export default function Login({ open = true, setOpen }) {
  const revalidator = useRevalidator();
  const navigate = useNavigate();
  const login = useMemo(() => new LoginApi(), []);
  const [email, setEmail] = useState("");
  const [register, setRegister] = useState(false);
  // Whether no account exists yet; unknown (null) while asking or if that fails.
  // Asked each time the dialog opens: MainLayout keeps it mounted, and the
  // answer changes once the first account is registered
  const [registrationOpen, setRegistrationOpen] = useState(null);

  useEffect(() => {
    if (!open) return;
    let ignore = false;
    fetchWrapper({ url: "register/open" })
      .then((answer) => {
        if (ignore) return;
        setRegistrationOpen(answer.open);
        setRegister(answer.open);
      })
      .catch(() => {}); // Keep the usual Sign In page
    return () => {
      ignore = true;
    };
  }, [open]);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // The dialog (MainLayout) closes and reloads the page's data; the /login
  // page has no dialog to close, so it goes to the Dashboard
  const loginSuccess = useCallback(async () => {
    if (!setOpen) return navigate("/");
    revalidator.revalidate();
    setOpen(false);
  }, [setOpen, revalidator, navigate]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);

    if (email === "") {
      setError("Email or Username is required");
      setIsSubmitting(false);

      return;
    } else setError(null);

    try {
      if (!register) {
        await login.init(event, loginSuccess);
      } else {
        const passkeyRegistration = new Register();
        await passkeyRegistration.init(event, loginSuccess);
      }
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      slotProps={{ backdrop: { sx: { backdropFilter: "blur(4px)" } } }}
      open={open}
    >
      <Box sx={style}>
        <Stack
          sx={{
            alignItems: "center",
            gap: 2,
          }}
        >
          <Avatar sx={{ m: 1, bgcolor: "primary.main" }}>
            <LockOutlined />
          </Avatar>
          <Typography component="h1" variant="h5">
            {register ? "Register" : "Sign In"}
          </Typography>
          <Box
            component="form"
            onSubmit={handleSubmit}
            noValidate
            sx={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 2,
            }}
          >
            {registrationOpen && (
              <Typography variant="body2">
                No account yet: register with a passkey to start your budget.
              </Typography>
            )}
            {error && <Alert severity="error">{error}</Alert>}
            <TextField
              fullWidth
              label="Email or Username"
              name="email"
              type="text"
              id="email"
              autoComplete={"given-name"}
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Button
              type="submit"
              fullWidth
              variant="contained"
              disabled={isSubmitting}
            >
              Submit
            </Button>
            {registrationOpen !== false && (
              <Button
                onClick={() => setRegister(!register)}
                variant="text"
                color="primary"
              >
                {register ? "Sign in" : "Register"}
              </Button>
            )}
          </Box>
        </Stack>
      </Box>
    </Modal>
  );
}
