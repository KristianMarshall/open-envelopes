// Settings > Accounts: makes a budget envelope the funding source of an
// investment account (its transactions become the account's Deposits and
// Withdrawals), or unlinks it. Linking previews what the envelope holds
// first; unlinking asks first.
import { useEffect, useId, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import { fundingSummary } from "./fundingSummary";
import { usePrivacyMode } from "../../Privacy/privacyMode";

/**
 * `account` is the grid row of the investment account, `envelopes` the
 * envelopes that can be chosen (the page leaves out the built-in ones and
 * those funding another account), `linkedName` the name of the account's
 * funding envelope. `saved(fundingCategoryID)` runs after a link or unlink
 * (null when unlinked).
 */
export default function FundingEnvelopeDialog({
  account,
  envelopes,
  linkedName,
  close,
  saved,
}) {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  const titleId = useId();
  const [categoryID, setCategoryID] = useState("");
  const [preview, setPreview] = useState(null);
  const [confirmingUnlink, setConfirmingUnlink] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const base = `portfolio/accounts/${account.portfolioAccountID}/funding`;
  const isLinked = account.fundingCategoryID != null;

  // Picking an envelope loads what linking it will do
  useEffect(() => {
    if (!categoryID) return;
    let current = true;
    fetchWrapper({ url: `${base}/preview?categoryID=${categoryID}` })
      .then((result) => current && setPreview(result))
      .catch((failure) => current && setError(failure.message));
    return () => {
      current = false;
    };
  }, [base, categoryID]);

  const send = async (request, fundingCategoryID) => {
    setBusy(true);
    setError("");
    try {
      await fetchWrapper({ url: base, ...request });
      saved(fundingCategoryID);
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  };
  const today = DateTime.now().toISODate();
  const text = preview && fundingSummary(preview, account.accountName);

  return (
    <Dialog
      open
      onClose={busy ? undefined : close}
      aria-labelledby={titleId}
      fullWidth
      maxWidth="sm"
    >
      <Box
        component="form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!isLinked && preview)
            send(
              {
                method: "PUT",
                body: { categoryID: Number(categoryID), today },
              },
              Number(categoryID),
            );
        }}
      >
        <DialogTitle id={titleId}>
          Funding envelope: {account.accountName}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}
            {isLinked ? (
              <>
                <Typography>
                  Funded by the envelope {linkedName ?? "(removed)"}: its
                  transactions are this account&rsquo;s deposits and
                  withdrawals.
                </Typography>
                {confirmingUnlink && (
                  <Alert severity="warning">
                    {account.accountName} will lose this cash history, and its
                    Net Worth entries from before its first remaining activity
                    are removed. The budget doesn&rsquo;t change.
                  </Alert>
                )}
              </>
            ) : (
              <>
                <TextField
                  select
                  label="Envelope"
                  value={categoryID}
                  onChange={(event) => {
                    setCategoryID(event.target.value);
                    setPreview(null);
                    setError("");
                  }}
                  slotProps={{ select: { native: true } }}
                >
                  <option value="">Choose an envelope</option>
                  {envelopes.map((envelope) => (
                    <option key={envelope.categoryID} value={envelope.categoryID}>
                      {envelope.categoryName}
                    </option>
                  ))}
                </TextField>
                {text && <Alert severity="info">{text.summary}</Alert>}
                {text?.warning && <Alert severity="warning">{text.warning}</Alert>}
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button type="button" onClick={close} disabled={busy}>
            Cancel
          </Button>
          {isLinked ? (
            <Button
              type="button"
              color={confirmingUnlink ? "error" : "primary"}
              disabled={busy}
              onClick={() =>
                confirmingUnlink
                  ? send({ method: "DELETE", body: { today } }, null)
                  : setConfirmingUnlink(true)
              }
            >
              {confirmingUnlink ? "Confirm unlink" : "Unlink"}
            </Button>
          ) : (
            <Button type="submit" disabled={busy || !preview}>
              Confirm link
            </Button>
          )}
        </DialogActions>
      </Box>
    </Dialog>
  );
}
