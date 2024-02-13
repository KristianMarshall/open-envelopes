import { useEffect, useState } from "react";

import {
  Avatar,
  Button,
  CssBaseline,
  TextField,
  Box,
  Typography,
  Container,
  Alert,
} from "@mui/material";
import { LockOutlined } from "@mui/icons-material";
import Register from "./attestation-register";
import LoginApi from "./assertion-login";
import { fetchWrapper } from "../../utils/api";
import { useNavigate } from "react-router-dom";

export default function Login() {
  const navigate = useNavigate();
  const [register, setRegister] = useState(false);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  //   const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  /*  useEffect(() => {
    if (isAuthenticated) {
      const { from } = location.state || { from: { pathname: "/" } };
      history.replace(from);
    }
  }, [isAuthenticated, history, location]); */

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!register) {
      const login = new LoginApi();
      await login.init(navigate);
    } else {
      setIsSubmitting(true);
      if (email === "") {
        setError("Email is required");
        setIsSubmitting(false);

        return;
      } else setError(null);
      const register = new Register();
      await register.init(event, navigate);
    }

    setIsSubmitting(false);
  };

  /*   useEffect(() => {
    const login = new LoginApi();
    login.init();
  }, []); */

  return (
    <Container component="main" maxWidth="xs">
      <CssBaseline />
      <Box
        sx={{
          marginTop: 8,
          display: "flex",
          flexDirection: "column",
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
        </Box>
        <Button
          onClick={() => setRegister(!register)}
          variant="text"
          color="primary"
        >
          {register ? "Sign in" : "Register"}
        </Button>
        <Button
          onClick={async () => await fetchWrapper({ url: "logout" })}
          variant="text"
          color="primary"
        >
          logout
        </Button>
      </Box>
    </Container>
  );
}
