import { Alert, Box, Typography } from "@mui/material";
import RowEditDialog from "../../Components/RowEditDialog";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { formatMoney, getCurrencyColour } from "../../utils/common";

function Line({ name, amount, color, bold = false }) {
  const fontWeight = bold ? "bold" : undefined;
  return (
    <Box
      component="li"
      sx={{ display: "flex", justifyContent: "space-between", gap: 1, py: 0.5 }}
    >
      <Typography noWrap sx={{ minWidth: 0, fontWeight }}>
        {name}
      </Typography>
      <Typography sx={{ flexShrink: 0, fontWeight, color }}>
        {formatMoney(amount)}
      </Typography>
    </Box>
  );
}

/**
 * Asks whether to fill the envelopes from a paycheque that was just added:
 * what each gets, the total, and what Available to Budget has after it.
 */
export default function FillEnvelopesDialog({
  received,
  envelopes,
  total,
  after,
  onFill,
  onClose,
}) {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  const listSx = { listStyle: "none", m: 0, p: 0 };
  return (
    <RowEditDialog
      title="Fill your envelopes?"
      saveLabel="Fill them"
      cancelLabel="Not now"
      onSave={onFill}
      onClose={onClose}
    >
      <Typography sx={{ textAlign: "center", color: "text.secondary" }}>
        {formatMoney(received)} received
      </Typography>
      <Box component="ul" aria-label="Envelopes" sx={listSx}>
        {envelopes.map((envelope) => (
          <Line key={envelope.categoryID} {...envelope} />
        ))}
      </Box>
      <Box
        component="ul"
        aria-label="Total"
        sx={{ ...listSx, pt: 1, borderTop: 1, borderColor: "divider" }}
      >
        <Line name="Total" amount={total} bold />
        <Line
          name="Available to Budget after"
          amount={after}
          color={getCurrencyColour(after)}
        />
      </Box>
      {after < 0 && (
        <Alert severity="warning">
          This is {formatMoney(-after)} more than you have. You can fill them
          anyway, or move money yourself from an envelope.
        </Alert>
      )}
    </RowEditDialog>
  );
}
