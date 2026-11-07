import { Link, isRouteErrorResponse, useRouteError } from "react-router";
import { Box, Button, Typography } from "@mui/material";

export default function Error() {
  const error = useRouteError();
  // A 401 means signed out: the sign-in dialog is open, so show an empty page
  if (error?.status === 401) return null;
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
