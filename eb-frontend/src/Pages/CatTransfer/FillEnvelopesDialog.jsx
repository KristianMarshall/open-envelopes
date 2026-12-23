import { Alert, Box, Typography } from "@mui/material";
import RowEditDialog from "../../Components/RowEditDialog";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { formatMoney, getCurrencyColour } from "../../utils/common";
import { dayText } from "../Transactions/Import/importText";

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

// Which money the question is about. After an import nobody typed it, so it
// says where it was found.
function reasonText(pay, received, imported) {
  if (!imported) return `${formatMoney(received)} received`;
  if (pay.length > 1)
    return `The file you just added has ${pay.length} paycheques, ${formatMoney(received)} in all.`;
  const [{ transactionDate, transactionMemo }] = pay;
  const memo = transactionMemo ? `, ${transactionMemo}` : "";
  return `The file you just added has a paycheque: ${formatMoney(received)} on ${dayText(transactionDate)}${memo}.`;
}

/**
 * Asks whether to fill the envelopes from a paycheque that was just added
 * (`pay`, the transactions; `imported` from a file): the total, what Available
 * to Budget has after it, and what each gets.
 */
export default function FillEnvelopesDialog({
  pay,
  received,
  imported,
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
      title="You got paid 🎉"
      saveLabel="Fill them"
      cancelLabel="Not now"
      onSave={onFill}
      onClose={onClose}
    >
      <Box sx={{ textAlign: "center" }}>
        <Typography sx={{ color: "text.secondary" }}>
          {reasonText(pay, received, imported)}
        </Typography>
        <Typography sx={{ mt: 1, fontWeight: 500 }}>
          Fill your envelopes with it?
        </Typography>
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          Each gets its share of this month&rsquo;s budget. For later, there is
          Got Paid on Envelope Transfer.
        </Typography>
      </Box>
      {/* Above the list, so it is in view however many envelopes there are */}
      <Box component="ul" aria-label="Total" sx={listSx}>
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
      <Box
        component="ul"
        aria-label="Envelopes"
        sx={{ ...listSx, pt: 1, borderTop: 1, borderColor: "divider" }}
      >
        {envelopes.map((envelope) => (
          <Line key={envelope.categoryID} {...envelope} />
        ))}
      </Box>
    </RowEditDialog>
  );
}
