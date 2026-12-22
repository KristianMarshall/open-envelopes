import { Button } from "@mui/material";
import { use } from "react";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { formatMoney } from "../../utils/common";
import { CoverContext } from "./coverContext";

/** "Cover $6.88" for an overspent envelope, else nothing */
export default function CoverButton({ row, showAmount = false }) {
  usePrivacyMode();
  const cover = use(CoverContext);
  if (!cover || row.header || !(row.Balance < 0)) return null;
  const label = `Cover ${formatMoney(-row.Balance)}`;
  return (
    <Button
      size="small"
      variant="outlined"
      aria-label={`${label} in ${row.Envelope}`}
      onClick={(event) => {
        // The row under it would open or edit the envelope
        event.stopPropagation();
        cover(row);
      }}
      onKeyDown={(event) => event.stopPropagation()}
      sx={{ flexShrink: 0, textTransform: "none", py: 0.25 }}
    >
      {showAmount ? label : "Cover"}
    </Button>
  );
}
