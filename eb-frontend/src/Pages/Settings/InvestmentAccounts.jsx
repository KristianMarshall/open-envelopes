// Settings > Accounts > Investment accounts: the accounts the Portfolio page
// tracks, kept apart from the budget's spendable accounts. Each can be hidden
// from the Accounts panel and linked to a Net Worth asset, whose month-end
// entries the portfolio then writes (the link is previewed, then confirmed).
import { useId, useState } from "react";
import { useLoaderData, useRevalidator } from "react-router";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  List,
  ListItem,
  ListItemText,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import { currencyFormatter } from "../../utils/common";

/**
 * A dialog's form: `submit` runs `action` (async); the dialog stays open and
 * shows the error when it throws.
 */
function useSubmit(action) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, submit };
}

/** Adds an account, or renames or hides `account` */
function AccountDialog({ account, items, close, saved }) {
  const titleId = useId();
  const [name, setName] = useState(account?.portfolioAccountName ?? "");
  const [hidden, setHidden] = useState(Boolean(account?.portfolioAccountHidden));
  const linkedItem = items.find(
    (item) => item.netWorthCatID === account?.netWorthCatID,
  );
  const { busy, error, submit } = useSubmit(async () => {
    await fetchWrapper({
      method: account ? "PATCH" : "POST",
      url: "portfolio/accounts",
      body: {
        ...(account && { portfolioAccountID: account.portfolioAccountID }),
        portfolioAccountName: name.trim(),
        portfolioAccountHidden: hidden,
      },
    });
    saved();
  });

  return (
    <Dialog
      open
      onClose={busy ? undefined : close}
      aria-labelledby={titleId}
      fullWidth
      maxWidth="xs"
    >
      <Box component="form" onSubmit={submit}>
        <DialogTitle id={titleId}>
          {account ? "Edit investment account" : "Add investment account"}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField
              autoFocus
              required
              label="Account name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              slotProps={{ htmlInput: { maxLength: 255 } }}
            />
            <FormControlLabel
              control={
                <Switch
                  checked={hidden}
                  onChange={(event) => setHidden(event.target.checked)}
                />
              }
              label="Hide from Accounts panel"
            />
            {account?.netWorthCatID != null && (
              <Typography variant="body2">
                Linked to {linkedItem?.netWorthCatName ?? "a Net Worth item"}
              </Typography>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={close} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" disabled={busy || !name.trim()}>
            Save
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

/**
 * Links `account` to a Net Worth asset, or unlinks it. Linking is two steps:
 * the first click previews the manual entries the link would replace, the
 * second (with the preview's token) confirms.
 */
function NetWorthLinkDialog({ account, items, close, saved }) {
  const titleId = useId();
  const [itemID, setItemID] = useState(String(account.netWorthCatID ?? ""));
  const [preview, setPreview] = useState(null);
  const base = `portfolio/accounts/${account.portfolioAccountID}/net-worth`;
  const { busy, error, setError, submit } = useSubmit(async () => {
    const today = DateTime.now().toISODate();
    const netWorthCatID = Number(itemID);
    try {
      if (!itemID) {
        await fetchWrapper({ method: "DELETE", url: base });
        saved();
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
        saved();
      }
    } catch (failure) {
      // What was previewed may be out of date: start again
      setPreview(null);
      throw failure;
    }
  });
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
        <DialogTitle id={titleId}>
          Net Worth link: {account.portfolioAccountName}
        </DialogTitle>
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
                        {currencyFormatter.format(entry.netWorthAmt)}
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

export default function InvestmentAccounts() {
  const { investmentAccounts, netWorthItems } = useLoaderData();
  const { revalidate } = useRevalidator();
  // The open dialog: { type: "account" | "link", account }
  const [dialog, setDialog] = useState(null);
  const items = netWorthItems.filter(
    (item) => item.netWorthCatType === "asset" && !item.netWorthCatDeleted,
  );
  const close = () => setDialog(null);
  const saved = () => {
    close();
    revalidate();
  };

  return (
    <Box
      component="section"
      id="investment-accounts"
      aria-labelledby="investment-accounts-title"
      // As wide as the Accounts grid above it
      sx={{ my: 2, px: 1, maxWidth: 480 }}
    >
      <Stack
        direction="row"
        sx={{
          gap: 1,
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
        }}
      >
        <Typography id="investment-accounts-title" variant="h6" component="h2">
          Investment accounts
        </Typography>
        <Button onClick={() => setDialog({ type: "account" })}>
          Add investment account
        </Button>
      </Stack>
      {investmentAccounts.length > 0 && (
        <List dense>
          {investmentAccounts.map((account) => (
            <ListItem
              key={account.portfolioAccountID}
              disableGutters
              sx={{ gap: 1, flexWrap: "wrap" }}
            >
              <ListItemText
                primary={account.portfolioAccountName}
                secondary={
                  account.portfolioAccountHidden
                    ? "Hidden from Accounts panel"
                    : undefined
                }
              />
              <Button
                onClick={() => setDialog({ type: "account", account })}
                aria-label={`Edit ${account.portfolioAccountName}`}
              >
                Edit
              </Button>
              <Button
                onClick={() => setDialog({ type: "link", account })}
                aria-label={`Net Worth link for ${account.portfolioAccountName}`}
              >
                {account.netWorthCatID == null ? "Link to Net Worth" : "Manage link"}
              </Button>
            </ListItem>
          ))}
        </List>
      )}
      {dialog?.type === "account" && (
        <AccountDialog
          account={dialog.account}
          items={items}
          close={close}
          saved={saved}
        />
      )}
      {dialog?.type === "link" && (
        <NetWorthLinkDialog
          account={dialog.account}
          items={items}
          close={close}
          saved={saved}
        />
      )}
    </Box>
  );
}
