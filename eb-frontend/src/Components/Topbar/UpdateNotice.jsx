// The app's version in the top bar. When a newer one has been published (the
// main loader's updates.latest, from GET /api/updates) it gets an orange dot:
// hovering names the new version and clicking says how to update, or, where
// the updater runs, offers Update now (InstallUpdateDialog.jsx) and says
// whether it installs tonight anyway. Always mounted, it also
// reports the browser's time zone once when the install has none yet and an
// updater or backup service is reporting (the updater's night is in it).
import { useEffect, useState } from "react";
import { Badge, Box, Button, ButtonBase, Link, Popover, Stack, Tooltip, Typography } from "@mui/material";
import { useRouteLoaderData } from "react-router";
import packageInfo from "../../../package.json";
import { routeIds } from "../../Routes/routes";
import { fetchWrapper } from "../../utils/api";
import { isNewerVersion } from "../../utils/version";
import InstallUpdateDialog from "./InstallUpdateDialog";

const UPDATE_STEPS_URL = "https://github.com/KristianMarshall/ReactEnvelopeBudget#updating";

const captionSx = { textAlign: "center", p: { xs: 0.5, sm: 1 }, opacity: 0.7, mt: "auto" };

// Once per page load
let timeZoneReported = false;

export default function UpdateNotice() {
  const { updates } = useRouteLoaderData(routeIds.main) ?? {};
  const [anchorEl, setAnchorEl] = useState(null);
  const [installOpen, setInstallOpen] = useState(false);
  const current = packageInfo.version;
  const latestVersion = updates?.latest;
  const needsTimeZone = updates?.timeZone === null && Boolean(updates.autoUpdate || updates.backup);

  useEffect(() => {
    if (!needsTimeZone || timeZoneReported) return;
    timeZoneReported = true;
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    fetchWrapper({ method: "PATCH", url: "updates", body: { timeZone } }).catch((error) =>
      console.warn(`Could not save the time zone: ${error.message}`),
    );
  }, [needsTimeZone]);

  if (!isNewerVersion(latestVersion, current))
    return (
      <Typography variant="caption" sx={captionSx}>
        v{current}
      </Typography>
    );

  return (
    <>
      <Tooltip title={`Update available: v${latestVersion}`}>
        <ButtonBase
          aria-label={`Version ${current}, update available`}
          onClick={(event) => setAnchorEl(event.currentTarget)}
          sx={{ borderRadius: 1, verticalAlign: "baseline" }}
        >
          <Badge color="warning" variant="dot" sx={{ "& .MuiBadge-dot": { top: 6, right: 4 } }}>
            <Typography variant="caption" sx={captionSx}>
              v{current}
            </Typography>
          </Badge>
        </ButtonBase>
      </Tooltip>
      <Popover
        open={Boolean(anchorEl)}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
      >
        <Stack spacing={1} sx={{ p: 2, maxWidth: "22rem" }}>
          <Typography variant="subtitle1" component="h2">
            Version {latestVersion} is available
          </Typography>
          {updates.autoUpdate ? (
            <>
              <Typography variant="body2">
                You have {current}.{" "}
                {updates.autoUpdate.enabled
                  ? "It installs automatically tonight, between 2 and 5 a.m., or you can install it now."
                  : "You can install it now; the budget is unavailable for a few minutes."}
              </Typography>
              <Box>
                <Button
                  variant="contained"
                  size="small"
                  onClick={() => {
                    setAnchorEl(null);
                    setInstallOpen(true);
                  }}
                >
                  {updates.installing ? "Updating…" : "Update now"}
                </Button>
              </Box>
            </>
          ) : (
            <Typography variant="body2">
              You have {current}. To update, run the setup command again in the budget&apos;s folder (built from
              the source: <code>git pull</code>, then <code>./scripts/setup.sh</code>).
            </Typography>
          )}
          <Link href={UPDATE_STEPS_URL} target="_blank" rel="noopener" variant="body2">
            How to update
          </Link>
          <Typography variant="caption" sx={{ color: "text.secondary" }}>
            Update checks can be turned off in Settings &gt; Display and updates.
          </Typography>
        </Stack>
      </Popover>
      {installOpen && (
        <InstallUpdateDialog
          version={latestVersion}
          installing={updates.installing}
          onClose={() => setInstallOpen(false)}
        />
      )}
    </>
  );
}
