import {
  Alert,
  FormControlLabel,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
  useColorScheme,
} from "@mui/material";
import { use, useState } from "react";
import { useRevalidator, useRouteLoaderData } from "react-router";
import { StateContext } from "../../Context";
import { routeIds } from "../../Routes/routes";
import { fetchWrapper } from "../../utils/api";
import { DENSITIES } from "../../Hooks/useGridDensity";
import SavedLayoutsSection from "../../SavedLayouts/SavedLayoutsSection";

// The install's daily update check (GET/PATCH /api/updates), shown here
// with the other display choices although it is saved for everyone
function UpdateCheckSwitch() {
  const { updateCheck = true } = useRouteLoaderData(routeIds.main) ?? {};
  const revalidator = useRevalidator();
  const [error, setError] = useState(null);
  // The value being saved, so the switch moves at once; null when idle (a
  // failed save then shows the saved value again)
  const [pending, setPending] = useState(null);

  async function change(enabled) {
    setPending(enabled);
    try {
      await fetchWrapper({ method: "PATCH", url: "updates", body: { enabled } });
      setError(null);
      await revalidator.revalidate();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setPending(null);
    }
  }

  return (
    <Stack spacing={0.5}>
      {error && <Alert severity="error">{error}</Alert>}
      <FormControlLabel
        label="Check for updates"
        control={<Switch checked={pending ?? updateCheck} onChange={(event) => change(event.target.checked)} />}
      />
      <Typography variant="caption" component="p" sx={{ color: "text.secondary" }}>
        Once a day the server asks GitHub whether a newer version is out, and the
        version in the top bar gets a dot when one is. Nothing about your budget
        is sent. Saved for everyone using this budget.
      </Typography>
    </Stack>
  );
}

export function DisplaySettings() {
  const { density, setDensity } = use(StateContext);
  const { mode, setMode } = useColorScheme();

  return (
    <Stack spacing={2} sx={{ maxWidth: "30rem" }}>
      <Typography variant="h5" component="h2">
        Display
      </Typography>
      <TextField
        select
        label="Theme"
        value={mode ?? "system"}
        onChange={(event) => setMode(event.target.value)}
        helperText="System follows this device's light or dark setting. Saved on this device only."
      >
        <MenuItem value="system">System</MenuItem>
        <MenuItem value="light">Light</MenuItem>
        <MenuItem value="dark">Dark</MenuItem>
      </TextField>
      <TextField
        select
        label="Row density"
        value={density}
        onChange={(event) => setDensity(event.target.value)}
        helperText="The height of the rows in every table. Saved on this device only."
      >
        {DENSITIES.map(({ value, label }) => (
          <MenuItem key={value} value={value}>
            {label}
          </MenuItem>
        ))}
      </TextField>
      <UpdateCheckSwitch />
      <SavedLayoutsSection />
    </Stack>
  );
}
