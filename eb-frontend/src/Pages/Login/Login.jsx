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
import { useRevalidator } from "react-router-dom";
import Register from "./attestation-register";
import { Stack } from "@mui/system";

const style = {
  position: "absolute",
  top: "50%",
  left: "50%",
  transform: "translate(-50%, -50%)",
  // width: 350,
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

  const loginSuccess = useCallback(() => {
    setOpen(false);
    revalidator.revalidate();
  }, [setOpen, revalidator]);

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!register) {
      await login.init(loginSuccess);
    } else {
      setIsSubmitting(true);
      if (email === "") {
        setError("Email is required");
        setIsSubmitting(false);

        return;
      } else setError(null);
      const register = new Register();
      await register.init(event, loginSuccess);
    }

    setIsSubmitting(false);
  };

  useEffect(() => {
    if (open) login.init(loginSuccess);
  }, [open, login, loginSuccess]);

  useEffect(() => {
    if (register) login.abortPendingLogin();
    else login.init(loginSuccess);
  }, [login, register, loginSuccess]);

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
              label="Email Address"
              name="email"
              type="email"
              id="email"
              autoComplete={register ? "email" : "email webauthn"}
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
