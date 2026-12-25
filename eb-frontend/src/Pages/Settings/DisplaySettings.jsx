import {
  FormControlLabel,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
  useColorScheme,
} from "@mui/material";
import { use } from "react";
import { StateContext } from "../../Context";
import { DENSITIES } from "../../Hooks/useGridDensity";
import { setPrivate, usePrivacyMode } from "../../Privacy/privacyMode";
import SavedLayoutsSection from "../../SavedLayouts/SavedLayoutsSection";
import UpdatesSection from "./UpdatesSection";
import SettingsColumns, { SettingsBlock } from "./SettingsColumns";
import ColoursSection from "./ColoursSection";
import GettingStartedSection from "./GettingStartedSection";
import SampleBudgetSection from "./SampleBudgetSection";
import SuggestionsSection from "./SuggestionsSection";

export function DisplaySettings() {
  const { density, setDensity } = use(StateContext);
  const { mode, setMode } = useColorScheme();
  const amountsHidden = usePrivacyMode();

  return (
    <SettingsColumns width="30rem">
      <SettingsBlock column="right">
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
        <Stack spacing={0.5}>
          <FormControlLabel
            label="Hide amounts"
            control={
              <Switch
                checked={amountsHidden}
                onChange={(event) => setPrivate(event.target.checked)}
              />
            }
          />
          <Typography variant="caption" component="p" sx={{ color: "text.secondary" }}>
            Shows every amount as $•••• for using the app in public or sharing
            your screen; the eye button in the top bar does the same. Fields you
            edit, copied cells and exports keep the real numbers, and so does the
            assistant&apos;s chat. Saved on this device only.
          </Typography>
        </Stack>
        <GettingStartedSection />
        <SampleBudgetSection />
      </SettingsBlock>
      <SettingsBlock column="left">
          <ColoursSection />
      </SettingsBlock>
      <SettingsBlock column="right">
          <SuggestionsSection />
          <UpdatesSection />
          <SavedLayoutsSection />
      </SettingsBlock>
    </SettingsColumns>
  );
}
