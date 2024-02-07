import { useState } from "react";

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

export default function Login() {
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    /* try {
      const res = await axios.post("/auth/login", {
        email,
        password,
      });
      if (res.status === 200) {
        setIsAuthenticated(true);
      } else {
        setError("Something went wrong. Please try again later.");
        setIsError(true);
      }
    } catch (error) {
      setError("Something went wrong. Please try again later.");
      setIsError(true);
    } */
    if (email === "") setError("Email is required");
    else setError(null);

    console.log("email: ", email);
    setIsSubmitting(false);
  };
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
            autoComplete="email"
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
      </Box>
    </Container>
  );
}
