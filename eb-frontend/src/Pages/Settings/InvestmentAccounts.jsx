// Investment accounts are managed separately from spendable budget accounts.
import { useId, useState } from "react";
import { useLoaderData, useRevalidator } from "react-router";
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, List, ListItem, ListItemText, Stack, Switch, TextField, Typography } from "@mui/material";
import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";
import { currencyFormatter } from "../../utils/common";

function AccountDialog({ account, items, close, saved }) {
  const titleId = useId();
  const [name, setName] = useState(account?.portfolioAccountName ?? "");
  const [hidden, setHidden] = useState(Boolean(account?.portfolioAccountHidden));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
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
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onClose={busy ? undefined : close} aria-labelledby={titleId} fullWidth maxWidth="xs">
      <Box component="form" onSubmit={save}>
        <DialogTitle id={titleId}>{account ? "Edit investment account" : "Add investment account"}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField autoFocus required label="Account name" value={name} onChange={(event) => setName(event.target.value)} slotProps={{ htmlInput: { maxLength: 255 } }} />
            <FormControlLabel control={<Switch checked={hidden} onChange={(event) => setHidden(event.target.checked)} />} label="Hide from Accounts panel" />
            {account?.netWorthCatID != null && <Typography variant="body2">Linked to {items.find((item) => item.netWorthCatID === account.netWorthCatID)?.netWorthCatName ?? "a Net Worth item"}</Typography>}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={close} disabled={busy}>Cancel</Button>
          <Button type="submit" disabled={busy || !name.trim()}>Save</Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

function NetWorthLinkDialog({ account, items, close, saved }) {
  const titleId = useId();
  const [item, setItem] = useState(String(account.netWorthCatID ?? ""));
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const base = `portfolio/accounts/${account.portfolioAccountID}/net-worth`;

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const today = DateTime.now().toISODate();
      const netWorthCatID = Number(item);
      if (!item) {
        await fetchWrapper({ method: "DELETE", url: base });
        saved();
      } else if (!preview) {
        setPreview(await fetchWrapper({ method: "POST", url: `${base}/preview`, body: { netWorthCatID, today } }));
      } else {
        await fetchWrapper({ method: "PUT", url: base, body: { netWorthCatID, today, token: preview.token } });
        saved();
      }
    } catch (failure) {
      setPreview(null);
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onClose={busy ? undefined : close} aria-labelledby={titleId} fullWidth maxWidth="sm">
      <Box component="form" onSubmit={submit}>
        <DialogTitle id={titleId}>Net Worth link: {account.portfolioAccountName}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField select label="Net Worth item" value={item} onChange={(event) => { setItem(event.target.value); setPreview(null); }} slotProps={{ select: { native: true } }}>
              <option value="">No link</option>
              {items.map(({ netWorthCatID, netWorthCatName }) => <option key={netWorthCatID} value={netWorthCatID}>{netWorthCatName}</option>)}
            </TextField>
            {!item && account.netWorthCatID != null && <Typography>Unlinking keeps generated entries as ordinary manual entries.</Typography>}
            {preview && (
              <>
                <Alert severity={preview.entries.length ? "warning" : "info"}>
                  {preview.entries.length} manual {preview.entries.length === 1 ? "entry" : "entries"} will be replaced. Unlinking will not restore the old amounts.
                </Alert>
                {preview.entries.length > 0 && (
                  <List dense>
                    {preview.entries.map(({ netWorthID, netWorthDate, netWorthAmt }) => <ListItem disableGutters key={netWorthID}>{netWorthDate}: {currencyFormatter.format(netWorthAmt)}</ListItem>)}
                  </List>
                )}
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={close} disabled={busy}>Cancel</Button>
          <Button type="submit" disabled={busy || (!item && account.netWorthCatID == null)}>
            {!item ? "Unlink" : preview ? "Confirm link" : "Preview link"}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

export default function InvestmentAccounts() {
  const { investmentAccounts, netWorthItems } = useLoaderData();
  const { revalidate } = useRevalidator();
  const [dialog, setDialog] = useState(null);
  const items = netWorthItems.filter((item) => item.netWorthCatType === "asset" && !item.netWorthCatDeleted);
  const close = () => setDialog(null);
  const saved = () => { close(); revalidate(); };

  return (
    <Box component="section" id="investment-accounts" aria-labelledby="investment-accounts-title" sx={{ my: 2, px: 1 }}>
      <Stack direction="row" sx={{ gap: 1, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
        <Typography id="investment-accounts-title" variant="h6" component="h2">Investment accounts</Typography>
        <Button onClick={() => setDialog({ type: "account" })}>Add investment account</Button>
      </Stack>
      {investmentAccounts.length > 0 && (
        <List dense>
          {investmentAccounts.map((account) => (
            <ListItem key={account.portfolioAccountID} disableGutters sx={{ gap: 1, flexWrap: "wrap" }}>
              <ListItemText primary={account.portfolioAccountName} secondary={account.portfolioAccountHidden ? "Hidden from Accounts panel" : undefined} />
              <Button onClick={() => setDialog({ type: "account", account })} aria-label={`Edit ${account.portfolioAccountName}`}>Edit</Button>
              <Button onClick={() => setDialog({ type: "link", account })} aria-label={`Net Worth link for ${account.portfolioAccountName}`}>
                {account.netWorthCatID == null ? "Link to Net Worth" : "Manage link"}
              </Button>
            </ListItem>
          ))}
        </List>
      )}
      {dialog?.type === "account" && <AccountDialog account={dialog.account} items={items} close={close} saved={saved} />}
      {dialog?.type === "link" && <NetWorthLinkDialog account={dialog.account} items={items} close={close} saved={saved} />}
    </Box>
  );
}
