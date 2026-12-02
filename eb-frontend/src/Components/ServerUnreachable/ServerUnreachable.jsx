// "Can't reach the server" (docs/plans/server-unreachable.md): shown in place
// of a page whose data can't be fetched (Pages/Error/Error.jsx, also on
// opening the app) and of the sign-in form (Login.jsx). It says what to
// check, comes back by itself once GET /api/health answers, and lists this
// device's backup copies with Save to a file (OfflineCopies), since they are
// the way to the budget while the server is gone. The app itself comes from
// the service worker's cache.
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { useRevalidator } from "react-router";
import { Box, Button, List, ListItem, ListItemText, Stack, Typography } from "@mui/material";
import { CloudOffOutlined } from "@mui/icons-material";
import { apiUrl } from "../../utils/api";
import OfflineCopies from "./OfflineCopies";

// How often the screen asks whether the server is back (ms)
const CHECK_EVERY = 10_000;

const subscribeOnline = (onChange) => {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
};
const isOnline = () => navigator.onLine;

// The public health check: no session, no rate limit, nothing about the budget
const serverAnswers = () =>
  fetch(apiUrl("health"), { cache: "no-store" }).then(
    (response) => response.ok,
    () => false,
  );

/**
 * @param {object} props
 * @param {() => unknown} [props.onRetry] - what brings the page back (default:
 *   revalidate the routes); called by Try again and when the server answers
 */
export default function ServerUnreachable({ onRetry }) {
  const revalidator = useRevalidator();
  const online = useSyncExternalStore(subscribeOnline, isOnline);
  const [retrying, setRetrying] = useState(false);
  const retry = () => (onRetry ? onRetry() : revalidator.revalidate());
  // The latest retry, without restarting the checks on every render
  const serverIsBack = useEffectEvent(() => retry());

  async function tryAgain() {
    setRetrying(true);
    try {
      await retry();
    } finally {
      setRetrying(false);
    }
  }

  // Asks every few seconds, when the device comes back online and when the
  // page is shown again; the page comes back by itself after an update or a
  // restart
  useEffect(() => {
    let current = true;
    const check = async () => {
      if (document.visibilityState === "hidden") return;
      if ((await serverAnswers()) && current) serverIsBack();
    };
    const timer = setInterval(check, CHECK_EVERY);
    window.addEventListener("online", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      current = false;
      clearInterval(timer);
      window.removeEventListener("online", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  return (
    <Stack spacing={3} sx={{ width: "100%", maxWidth: 640, mx: "auto", py: { xs: 2, sm: 4 } }}>
      <Stack spacing={1} sx={{ alignItems: "flex-start" }}>
        <CloudOffOutlined sx={{ fontSize: 48, color: "text.secondary" }} />
        <Typography variant="h4" component="h1">
          {online ? "Can't reach the server" : "This device is offline"}
        </Typography>
        <Typography sx={{ color: "text.secondary" }}>
          {online
            ? "The app can't reach the budget's server, so nothing can be read or saved right now."
            : "This device has no connection, so the budget can't be read or saved right now."}
        </Typography>
      </Stack>
      <Box>
        <Typography>Things to check:</Typography>
        <List dense sx={{ listStyleType: "disc", pl: 3 }}>
          {[
            "Is the computer or server the budget runs on turned on?",
            "If it runs in Docker (Docker Desktop on a computer), is Docker running?",
            "Is this device online? If you open the budget through Tailscale, is Tailscale on, on this device?",
            "An update or a restore takes the server away for a few minutes.",
          ].map((text) => (
            <ListItem key={text} sx={{ display: "list-item", px: 0 }}>
              <ListItemText primary={text} />
            </ListItem>
          ))}
        </List>
        <Typography sx={{ color: "text.secondary" }}>
          This page checks again every few seconds and comes back by itself.
        </Typography>
      </Box>
      <Box>
        <Button variant="contained" onClick={tryAgain} loading={retrying}>
          Try again
        </Button>
      </Box>
      <OfflineCopies />
    </Stack>
  );
}
