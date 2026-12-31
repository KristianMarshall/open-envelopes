// The app's version in the sidebar, above Send feedback. When a newer one is
// published (the main loader's updates.latest, from GET /api/updates) it gets
// an orange dot: hovering names the new version and clicking says how to
// update, or, where the updater runs, offers Update now
// (InstallUpdateDialog.jsx) and says whether it installs tonight anyway. On a
// hosted household it says the update is installed for them. On a
// phone, where the sidebar is a closed drawer, the top bar's menu button has
// the dot too (Topbar.jsx).
import { useState } from "react";
import { Badge, Box, Button, ButtonBase, Link, Popover, Stack, Tooltip, Typography } from "@mui/material";
import { useRouteLoaderData } from "react-router";
import packageInfo from "../../../package.json";
import { routeIds } from "../../Routes/routes";
import { isNewerVersion } from "../../utils/version";
import InstallUpdateDialog from "./InstallUpdateDialog";

const UPDATE_STEPS_URL = "https://github.com/KristianMarshall/open-envelopes#updating";

/**
 * @param {Object} props
 * @param {boolean} props.wide - The names show beside the icons; otherwise only
 *   the icons do, and the version is centred over them
 */
export default function UpdateNotice({ wide }) {
  const { updates } = useRouteLoaderData(routeIds.main) ?? {};
  const [anchorEl, setAnchorEl] = useState(null);
  const [installOpen, setInstallOpen] = useState(false);
  const current = packageInfo.version;
  const latestVersion = updates?.latest;
  const version = (
    <Typography variant="caption" sx={{ color: "text.secondary" }}>
      v{current}
    </Typography>
  );
  // In line with the icons below it (SidebarItem.jsx)
  const lineSx = { px: wide ? 2.5 : 0, textAlign: wide ? "left" : "center" };

  // tests/support/screenshot.css leaves the line out of screenshots
  if (!isNewerVersion(latestVersion, current))
    return (
      <Box data-app-version sx={lineSx}>
        {version}
      </Box>
    );

  return (
    <Box data-app-version sx={lineSx}>
      <Tooltip title={`Update available: v${latestVersion}`}>
        <ButtonBase
          aria-label={`Version ${current}, update available`}
          onClick={(event) => setAnchorEl(event.currentTarget)}
          sx={{ borderRadius: 1 }}
        >
          <Badge color="warning" variant="dot">
            {version}
          </Badge>
        </ButtonBase>
      </Tooltip>
      <Popover
        open={Boolean(anchorEl)}
        anchorEl={anchorEl}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: "top", horizontal: "left" }}
        transformOrigin={{ vertical: "bottom", horizontal: "left" }}
      >
        <Stack spacing={1} sx={{ p: 2, maxWidth: "22rem" }}>
          <Typography variant="subtitle1" component="h2">
            Version {latestVersion} is available
          </Typography>
          {updates.hosted ? (
            <Typography variant="body2">
              You have {current}. Your budget is hosted, so there&apos;s nothing for you to do: the update is
              installed for you.
            </Typography>
          ) : updates.autoUpdate ? (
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
          {!updates.hosted && (
            <Link href={UPDATE_STEPS_URL} target="_blank" rel="noopener" variant="body2">
              How to update
            </Link>
          )}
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
    </Box>
  );
}
