// Settings > Display and updates: the user's colours (plan:
// docs/features/user-theming.md). An accent swatch or a colour of their own
// made with a hue slider and a depth slider (never refused: one too light for
// text is darkened a little, and the colour the app uses is the one saved), the
// side panels and the dark scheme's top bar, saved to the user's account
// through MainLayout's saveThemeChoices; the app changes at once, so it is its
// own preview. The first accent picked also tints the panels and the dark top
// bar, for a user who never chose those (null saved; "neutral" and "grey" are
// choices, so they are kept).
import { Check } from "@mui/icons-material";
import {
  Box,
  Button,
  MenuItem,
  Slider,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { use, useState } from "react";
import { StateContext } from "../../Context";
import { colourFromSliders, hslToHex, readableAccent, slidersFromColour } from "../../Theme/accentColour";
import { ACCENTS, DEFAULT_CHOICES } from "../../Theme/MainTheme";

const HUE_RAIL = `linear-gradient(to right, ${[0, 60, 120, 180, 240, 300, 360]
  .map((hue) => hslToHex(hue, 70, 50))
  .join(", ")})`;

// A slider with a coloured rail and a big thumb to hold with a finger
const sliderSx = (rail, thumb) => ({
  height: 14,
  "& .MuiSlider-rail": { opacity: 1, background: rail, height: 14, borderRadius: 7 },
  "& .MuiSlider-track": { display: "none" },
  "& .MuiSlider-thumb": {
    width: 32,
    height: 32,
    bgcolor: thumb,
    border: "3px solid #fff",
    boxShadow: 3,
  },
});

export default function ColoursSection() {
  const { themeChoices, saveThemeChoices } = use(StateContext);
  const accent = themeChoices.accent ?? DEFAULT_CHOICES.accent;
  const swatch = ACCENTS.find((entry) => entry.name === accent);
  const choose = (change) => saveThemeChoices({ ...themeChoices, ...change });
  // Picking an accent also tints the panels and the dark top bar, unless the
  // user chose those (a null is a choice never made)
  const pick = (colour) =>
    choose({
      accent: colour,
      panels: themeChoices.panels ?? "tinted",
      darkTopBar: themeChoices.darkTopBar ?? "accent",
    });

  // The sliders' positions while the user's own colour is being made: the
  // colour in use until they touch one, and kept after (the saved colour may
  // be a darkened one, which would move them)
  const [draft, setDraft] = useState(null);
  const inUse = swatch ? swatch.colours[swatch.shade] : accent;
  const sliders = draft ?? slidersFromColour(inUse);
  const wanted = colourFromSliders(sliders.hue, sliders.depth);
  const used = draft ? readableAccent(wanted) : inUse;
  const adjusted = draft !== null && used !== wanted;
  const change = (next) => setDraft({ ...sliders, ...next });
  const save = (next) => {
    setDraft({ ...sliders, ...next });
    pick(readableAccent(colourFromSliders(next.hue ?? sliders.hue, next.depth ?? sliders.depth)));
  };

  const isDefault =
    accent === DEFAULT_CHOICES.accent &&
    (themeChoices.panels ?? "neutral") === DEFAULT_CHOICES.panels &&
    (themeChoices.darkTopBar ?? "grey") === DEFAULT_CHOICES.darkTopBar;

  return (
    <Stack spacing={2} component="section" aria-labelledby="colours" data-tour="colours">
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
            pick(name);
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
      <Stack spacing={1.5} role="group" aria-labelledby="own-colour-label">
        <Typography variant="body2" id="own-colour-label">
          Your own colour
        </Typography>
        <Box sx={{ px: 2 }}>
          <Typography variant="caption" id="hue-label" sx={{ color: "text.secondary" }}>
            Hue
          </Typography>
          <Slider
            aria-labelledby="hue-label"
            min={0}
            max={360}
            step={1}
            value={sliders.hue}
            onChange={(_event, hue) => change({ hue })}
            onChangeCommitted={(_event, hue) => save({ hue })}
            sx={sliderSx(HUE_RAIL, wanted)}
          />
        </Box>
        <Box sx={{ px: 2 }}>
          <Typography variant="caption" id="depth-label" sx={{ color: "text.secondary" }}>
            Depth, from light to dark
          </Typography>
          <Slider
            aria-labelledby="depth-label"
            min={0}
            max={100}
            step={1}
            value={sliders.depth}
            onChange={(_event, depth) => change({ depth })}
            onChangeCommitted={(_event, depth) => save({ depth })}
            sx={sliderSx(
              `linear-gradient(to right, ${colourFromSliders(sliders.hue, 0)}, ${colourFromSliders(sliders.hue, 100)})`,
              wanted,
            )}
          />
        </Box>
        <Stack direction="row" spacing={2} sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 1 }}>
          <Box
            aria-label={`In use: ${used}`}
            role="img"
            sx={{ width: 40, height: 40, borderRadius: "50%", bgcolor: used, flexShrink: 0 }}
          />
          <Button
            variant="contained"
            disableElevation
            sx={{ bgcolor: used, color: "#fff", "&:hover": { bgcolor: used } }}
          >
            Sample button
          </Button>
          {adjusted && (
            <Typography variant="body2" role="status" sx={{ color: "text.secondary" }}>
              Adjusted a little so text stays readable.
            </Typography>
          )}
        </Stack>
      </Stack>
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
