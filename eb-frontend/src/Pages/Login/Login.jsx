import { useCallback, useMemo, useState } from "react";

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
import { useRevalidator } from "react-router-dom";
import Register from "./attestation-register";
import { Stack } from "@mui/system";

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
  const login = useMemo(() => new LoginApi(), []);
  const [email, setEmail] = useState("");
  const [register, setRegister] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loginSuccess = useCallback(async () => {
    revalidator.revalidate();
    setOpen(false);
  }, [setOpen, revalidator]);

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
            <Button
              onClick={() => setRegister(!register)}
              variant="text"
              color="primary"
            >
              {register ? "Sign in" : "Register"}
            </Button>
          </Box>
        </Stack>
      </Box>
    </Modal>
  );
}
