// Settings > Display and updates: the user's colours (plan:
// docs/plans/user-theming.md). An accent swatch or a custom colour, the side
// panels and the dark scheme's top bar, saved to the user's account through
// MainLayout's saveThemeChoices; the app changes at once, so it is its own
// preview.
import { Check } from "@mui/icons-material";
import {
  Box,
  Button,
  MenuItem,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { use, useEffect, useEffectEvent, useRef, useState } from "react";
import { StateContext } from "../../Context";
import { ACCENTS, DEFAULT_CHOICES, customAccentProblem } from "../../Theme/MainTheme";

const CUSTOM_HELP = "Your own colour, dark enough to read as text on white.";

export default function ColoursSection() {
  const { themeChoices, saveThemeChoices } = use(StateContext);
  const accent = themeChoices.accent ?? DEFAULT_CHOICES.accent;
  const swatch = ACCENTS.find((entry) => entry.name === accent);
  const choose = (change) => saveThemeChoices({ ...themeChoices, ...change });

  // The colour input's value while the picker is open; it's applied when the
  // picker closes (the native change event: React's onChange fires on every
  // move, and each would re-theme the app and save)
  const [draft, setDraft] = useState(null);
  const customRef = useRef(null);
  const applyCustom = useEffectEvent((colour) => {
    if (customAccentProblem(colour) === null) choose({ accent: colour });
  });
  useEffect(() => {
    const input = customRef.current;
    const listener = () => applyCustom(input.value);
    input.addEventListener("change", listener);
    return () => input.removeEventListener("change", listener);
  }, []);
  const customValue = draft ?? (swatch ? swatch.colours[swatch.shade] : accent);
  const problem = draft ? customAccentProblem(draft) : null;

  const isDefault =
    accent === DEFAULT_CHOICES.accent &&
    (themeChoices.panels ?? "neutral") === DEFAULT_CHOICES.panels &&
    (themeChoices.darkTopBar ?? "grey") === DEFAULT_CHOICES.darkTopBar;

  return (
    <Stack spacing={2} component="section" aria-labelledby="colours">
      <Box>
        <Typography id="colours" variant="h6" component="h3">
          Colours
        </Typography>
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          Saved to your account, so they follow you to every device. Money stays green and red.
        </Typography>
      </Box>
      <Stack spacing={1}>
        <Typography variant="body2" id="accent-label">
          Accent
        </Typography>
        <ToggleButtonGroup
          exclusive
          aria-labelledby="accent-label"
          value={swatch ? accent : null}
          onChange={(_event, name) => {
            if (!name) return;
            setDraft(null);
            choose({ accent: name });
          }}
          sx={{ flexWrap: "wrap", gap: 1, "& .MuiToggleButtonGroup-grouped": { border: 0, borderRadius: "50%" } }}
        >
          {ACCENTS.map(({ name, label, colours, shade }) => (
            <ToggleButton key={name} value={name} aria-label={label} sx={{ p: 0.5 }}>
              <Box
                sx={{
                  width: 32,
                  height: 32,
                  borderRadius: "50%",
                  bgcolor: colours[shade],
                  color: "#fff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {name === accent && <Check fontSize="small" />}
              </Box>
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      </Stack>
      <TextField
        type="color"
        label="Custom colour"
        value={customValue}
        onChange={(event) => setDraft(event.target.value)}
        error={Boolean(problem)}
        helperText={problem ?? (swatch ? CUSTOM_HELP : `In use. ${CUSTOM_HELP}`)}
        inputRef={customRef}
        sx={{ maxWidth: "12rem" }}
      />
      <TextField
        select
        label="Side panels"
        value={themeChoices.panels ?? "neutral"}
        onChange={(event) => choose({ panels: event.target.value })}
        helperText="The menu and the Accounts panel beside the page."
      >
        <MenuItem value="neutral">Neutral</MenuItem>
        <MenuItem value="tinted">Tinted with the accent</MenuItem>
      </TextField>
      <TextField
        select
        label="Top bar in dark mode"
        value={themeChoices.darkTopBar ?? "grey"}
        onChange={(event) => choose({ darkTopBar: event.target.value })}
        helperText="In light mode the top bar is always the accent."
      >
        <MenuItem value="grey">Grey</MenuItem>
        <MenuItem value="accent">Accent</MenuItem>
      </TextField>
      <Box>
        <Button
          variant="outlined"
          disabled={isDefault}
          onClick={() => {
            setDraft(null);
            saveThemeChoices({});
          }}
        >
          Reset colours
        </Button>
      </Box>
    </Stack>
  );
}
