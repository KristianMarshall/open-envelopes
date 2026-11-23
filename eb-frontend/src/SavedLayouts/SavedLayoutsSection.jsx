// The "Saved layouts" section of Settings > Display: the tables and charts of
// the registry, ticked to choose which go back to their defaults. Only the
// ones with something saved on this device can be ticked.
import { use, useState } from "react";
import {
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControlLabel,
  FormGroup,
  Stack,
  Typography,
} from "@mui/material";
import { StateContext } from "../Context";
import { SAVED_VIEWS } from "./registry";
import { removeSaved, savedIds } from "./storage";

export default function SavedLayoutsSection() {
  const { setSnackbar } = use(StateContext);
  const [saved, setSaved] = useState(savedIds);
  const [ticked, setTicked] = useState([]);
  const [confirming, setConfirming] = useState(false);

  const tickedViews = SAVED_VIEWS.filter((view) => ticked.includes(view.id));
  const toggle = (id) =>
    setTicked((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );

  const reset = () => {
    tickedViews.forEach((view) => removeSaved(view.id));
    setSnackbar({
      children:
        tickedViews.length === 1
          ? `${tickedViews[0].label} is back to its defaults`
          : `${tickedViews.length} layouts are back to their defaults`,
      severity: "success",
    });
    setSaved(savedIds());
    setTicked([]);
    setConfirming(false);
  };

  return (
    <Stack spacing={1} component="section" aria-labelledby="saved-layouts">
      <Typography id="saved-layouts" variant="h6" component="h3">
        Saved layouts
      </Typography>
      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        Tables remember their columns and charts their switches, on this device
        only. Tick the ones to put back to their defaults.
      </Typography>
      <FormGroup>
        {SAVED_VIEWS.map((view) => (
          <FormControlLabel
            key={view.id}
            label={view.label}
            disabled={!saved.includes(view.id)}
            control={
              <Checkbox
                size="small"
                checked={ticked.includes(view.id)}
                onChange={() => toggle(view.id)}
              />
            }
          />
        ))}
      </FormGroup>
      <Button
        variant="outlined"
        disabled={ticked.length === 0}
        onClick={() => setConfirming(true)}
        sx={{ alignSelf: "flex-start" }}
      >
        Reset selected
      </Button>
      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        aria-labelledby="reset-layouts-title"
      >
        <DialogTitle id="reset-layouts-title">Reset these layouts?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {tickedViews.map((view) => view.label).join(", ")} will go back to
            their defaults on this device.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirming(false)}>Cancel</Button>
          <Button color="error" onClick={reset}>
            Reset
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
