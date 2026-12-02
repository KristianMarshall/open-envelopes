import { Link, isRouteErrorResponse, useRouteError } from "react-router";
import { Box, Button, Typography } from "@mui/material";
import { isUnreachable } from "../../utils/unreachable";
import ServerUnreachable from "../../Components/ServerUnreachable/ServerUnreachable";
import BrowserThemeProvider from "../../Theme/BrowserThemeProvider";

/**
 * A route's errorElement. `root` is for the routes without MainLayout (the
 * main route itself, /login, /link), which bring their own theme.
 */
export default function Error({ root = false }) {
  if (!root) return <ErrorPage />;
  // MainLayout's padding isn't there
  return (
    <BrowserThemeProvider>
      <Box sx={{ px: 2 }}>
        <ErrorPage />
      </Box>
    </BrowserThemeProvider>
  );
}

function ErrorPage() {
  const error = useRouteError();
  // A 401 means signed out: the sign-in dialog is open, so show an empty page
  if (error?.status === 401) return null;
  // The server is off or the device offline: what to check, and the way back
  if (isUnreachable(error)) return <ServerUnreachable />;
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  // Not-found is expected; anything else is worth a console trace
  if (!notFound) console.error(error);

  let message = "Sorry, an unexpected error has occurred.";
  if (notFound) {
    message = "Sorry, we couldn't find that page.";
  } else if (error?.statusText || error?.message) {
    message = `${message} ${error.statusText || error.message}`;
  }

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 2,
        width: "100%",
        py: 8,
        textAlign: "center",
      }}
    >
      <Typography variant="h3" component="h1">
        {notFound ? "Page not found" : "Oops!"}
      </Typography>
      <Typography sx={{ color: "text.secondary" }}>{message}</Typography>
      <Button variant="contained" component={Link} to="/" nativeButton={false}>
        Back to the dashboard
      </Button>
    </Box>
  );
}
