import { useEffect, useMemo, useState } from "react";

import {
  Avatar,
  Button,
  CssBaseline,
  TextField,
  Box,
  Typography,
  Container,
  Alert,
  useMediaQuery,
  createTheme,
  ThemeProvider,
} from "@mui/material";
import { LockOutlined } from "@mui/icons-material";
import LoginApi from "./assertion-login";
import { useNavigate } from "react-router-dom";
import mainTheme from "../../Theme/MainTheme";

export default function Login() {
  const prefersDarkMode = useMediaQuery("(prefers-color-scheme: dark)");
  const navigate = useNavigate();
  const login = useMemo(() => new LoginApi(), []);
  const [email, setEmail] = useState("");
  const [error /* , setError */] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const theme = useMemo(
    () =>
      createTheme({
        palette: {
          mode: prefersDarkMode ? "dark" : "light",
        },
        ...mainTheme,
      }),
    [prefersDarkMode]
  );

  const handleSubmit = async (event) => {
    event.preventDefault();

    setIsSubmitting(true);

    await login.init(navigate);

    setIsSubmitting(false);
  };

  useEffect(() => {
    login.init(navigate);
  }, [login, navigate]);

  return (
    <ThemeProvider theme={theme}>
      <Container
        component="main"
        maxWidth="xs"
        sx={{
          height: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <CssBaseline />
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 2,
            backgroundColor: "grey.800", // This adds a background color
            borderRadius: "20px", // This adds rounded corners
            padding: "20px", // This adds some padding
          }}
        >
          <Avatar sx={{ m: 1, bgcolor: "primary.main" }}>
            <LockOutlined />
          </Avatar>
          <Typography component="h1" variant="h5">
            Sign In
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
              autoComplete={"email webauthn"}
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
        </Box>
      </Container>
    </ThemeProvider>
  );
}
