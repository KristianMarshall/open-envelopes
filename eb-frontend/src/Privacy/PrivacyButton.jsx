// The top bar's eye button: turns privacy mode on and off on this device
// (`privacyMode.js`), one tap away when the app is used in public. Settings >
// Display has the same switch.
import { Visibility, VisibilityOff } from "@mui/icons-material";
import { IconButton, Tooltip } from "@mui/material";
import { setPrivate, usePrivacyMode } from "./privacyMode";

export default function PrivacyButton() {
  const hidden = usePrivacyMode();
  const label = hidden ? "Show amounts" : "Hide amounts";
  return (
    <Tooltip title={label}>
      <IconButton
        color="inherit"
        aria-label={label}
        aria-pressed={hidden}
        onClick={() => setPrivate(!hidden)}
      >
        {hidden ? <VisibilityOff /> : <Visibility />}
      </IconButton>
    </Tooltip>
  );
}
