// Settings > Accounts: links an investment account to a Net Worth asset, or
// unlinks it. The portfolio then writes the item's month-end entries. Linking
// is two steps: the first click previews the manual entries the link would
// replace, the second (with the preview's token) confirms.
import { useId, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  List,
  ListItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import { formatMoney } from "../../utils/common";
import { usePrivacyMode } from "../../Privacy/privacyMode";

/**
 * `account` is the grid row of the investment account, `items` the Net Worth
 * assets to choose from. `saved(netWorthCatID)` runs after a link or unlink
 * (null when unlinked).
 */
export default function NetWorthLinkDialog({ account, items, close, saved }) {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  const titleId = useId();
  const [itemID, setItemID] = useState(String(account.netWorthCatID ?? ""));
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const base = `portfolio/accounts/${account.portfolioAccountID}/net-worth`;

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const today = DateTime.now().toISODate();
    const netWorthCatID = Number(itemID);
    try {
      if (!itemID) {
        await fetchWrapper({ method: "DELETE", url: base });
        saved(null);
      } else if (!preview) {
        setPreview(
          await fetchWrapper({
            method: "POST",
            url: `${base}/preview`,
            body: { netWorthCatID, today },
          }),
        );
      } else {
        await fetchWrapper({
          method: "PUT",
          url: base,
          body: { netWorthCatID, today, token: preview.token },
        });
        saved(netWorthCatID);
      }
    } catch (failure) {
      // What was previewed may be out of date: start again
      setPreview(null);
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  };
  const replaced = preview?.entries ?? [];

  return (
    <Dialog
      open
      onClose={busy ? undefined : close}
      aria-labelledby={titleId}
      fullWidth
      maxWidth="sm"
    >
      <Box component="form" onSubmit={submit}>
        <DialogTitle id={titleId}>Net Worth link: {account.accountName}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField
              select
              label="Net Worth item"
              value={itemID}
              onChange={(event) => {
                setItemID(event.target.value);
                setPreview(null);
                setError("");
              }}
              slotProps={{ select: { native: true } }}
            >
              <option value="">No link</option>
              {items.map((item) => (
                <option key={item.netWorthCatID} value={item.netWorthCatID}>
                  {item.netWorthCatName}
                </option>
              ))}
            </TextField>
            {!itemID && account.netWorthCatID != null && (
              <Typography>
                Unlinking keeps the generated entries as ordinary entries.
              </Typography>
            )}
            {preview && (
              <>
                <Alert severity={replaced.length ? "warning" : "info"}>
                  {replaced.length} manual{" "}
                  {replaced.length === 1 ? "entry" : "entries"} will be
                  replaced. Unlinking will not bring the old amounts back.
                </Alert>
                {replaced.length > 0 && (
                  <List dense>
                    {replaced.map((entry) => (
                      <ListItem disableGutters key={entry.netWorthID}>
                        {entry.netWorthDate}:{" "}
                        {formatMoney(entry.netWorthAmt)}
                      </ListItem>
                    ))}
                  </List>
                )}
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={close} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="submit"
            disabled={busy || (!itemID && account.netWorthCatID == null)}
          >
            {!itemID ? "Unlink" : preview ? "Confirm link" : "Preview link"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
