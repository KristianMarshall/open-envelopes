import { MenuItem, Stack, TextField, useColorScheme } from "@mui/material";
import { use } from "react";
import { StateContext } from "../../Context";
import { DENSITIES } from "../../Hooks/useGridDensity";
import SavedLayoutsSection from "../../SavedLayouts/SavedLayoutsSection";
import UpdatesSection from "./UpdatesSection";
import ColoursSection from "./ColoursSection";
import GettingStartedSection from "./GettingStartedSection";

export function DisplaySettings() {
  const { density, setDensity } = use(StateContext);
  const { mode, setMode } = useColorScheme();

  return (
    <Stack spacing={2} sx={{ maxWidth: "30rem" }}>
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
      <GettingStartedSection />
      <ColoursSection />
      <UpdatesSection />
      <SavedLayoutsSection />
    </Stack>
  );
}
