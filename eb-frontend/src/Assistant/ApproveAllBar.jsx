// Above the composer while the newest reply has two or more changes waiting:
// "Approve all" or "Deny all" answers every card at once. Each answer goes
// through the panel's `onRespond` (useChat's addToolApprovalResponse), the
// same as a card's own button, so useChat sends one continuation once the
// last is answered, and each approved change is still its own undo step.
import { Alert, Button, Stack } from "@mui/material";
import { useState } from "react";

export default function ApproveAllBar({ approvalIDs, onRespond }) {
  const [busy, setBusy] = useState(false);
  if (approvalIDs.length < 2) return null;

  const respondAll = async (approved) => {
    setBusy(true);
    try {
      for (const id of approvalIDs) await onRespond({ id, approved });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Alert
      severity="info"
      action={
        <Stack direction="row" spacing={1}>
          <Button
            color="success"
            variant="contained"
            size="small"
            disabled={busy}
            onClick={() => respondAll(true)}
            sx={{ whiteSpace: "nowrap" }}
          >
            Approve all
          </Button>
          <Button
            size="small"
            disabled={busy}
            onClick={() => respondAll(false)}
            sx={{ whiteSpace: "nowrap" }}
          >
            Deny all
          </Button>
        </Stack>
      }
      sx={{ alignItems: "center" }}
    >
      {approvalIDs.length} changes waiting
    </Alert>
  );
}
