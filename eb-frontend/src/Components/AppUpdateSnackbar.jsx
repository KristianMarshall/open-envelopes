// "A new version of the app is ready" (plan: docs/features/update-now-and-reload.md):
// shown while a new service worker waits (serviceWorker.js), until Reload or
// the close button. The app never reloads by itself, so it doesn't change
// under the user. Closing hides it for this page load. Mounted once in
// MainLayout, with its own Snackbar so other messages don't replace it.
import { useEffect, useState, useSyncExternalStore } from "react";
import { Close } from "@mui/icons-material";
import { Alert, Button, IconButton, Snackbar } from "@mui/material";
import { useRouteLoaderData } from "react-router";
import packageInfo from "../../package.json";
import { routeIds } from "../Routes/routes";
import { checkForNewVersion, isNewVersionWaiting, reloadToUpdate, subscribe } from "../serviceWorker";
import { isNewerVersion } from "../utils/version";

export default function AppUpdateSnackbar() {
  const waiting = useSyncExternalStore(subscribe, isNewVersionWaiting);
  const [closed, setClosed] = useState(false);
  // The server runs a newer version than this page (after an update):
  // look for it now rather than at the next hourly check
  const running = useRouteLoaderData(routeIds.main)?.updates?.autoUpdate?.running;
  const serverIsNewer = isNewerVersion(running, packageInfo.version);
  useEffect(() => {
    if (serverIsNewer) checkForNewVersion();
  }, [serverIsNewer]);

  return (
    <Snackbar open={waiting && !closed} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
      <Alert
        severity="info"
        variant="filled"
        // An action replaces the Alert's own close button, so both are here
        action={
          <>
            {/* Outlined, so it reads as a button on the filled alert */}
            <Button color="inherit" variant="outlined" size="small" onClick={reloadToUpdate}>
              Reload
            </Button>
            <IconButton color="inherit" size="small" aria-label="Close" onClick={() => setClosed(true)}>
              <Close fontSize="small" />
            </IconButton>
          </>
        }
      >
        A new version of the app is ready.
      </Alert>
    </Snackbar>
  );
}
