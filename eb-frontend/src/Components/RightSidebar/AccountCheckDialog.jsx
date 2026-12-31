// Compares an account with the bank (docs/code/account-check.md): the same
// balance saves today as the day it was last checked; a different one is typed
// in, and the dialog helps to find the difference. Opened by a tap on an
// account in the Accounts panel.
import { useEffect, useId, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { useRevalidator } from "react-router";
import useBackCloses from "../../Hooks/useBackCloses";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import {
  clearTransactions,
  correctAndCheck,
  markChecked,
} from "../../Undo/resources/account";
import { fetchWrapper } from "../../utils/api";
import { parseAmount } from "../../utils/amount";
import {
  formatMoney,
  getCurrencyColour,
  shortDate,
} from "../../utils/common";
import AmountField from "../AmountField";
import { checkedText, differenceOf, findCleared } from "./accountCheck";

// The account's pending transactions, newest first, each with its place's name
async function readPending(accountID) {
  const [transactions, vendors] = await Promise.all([
    fetchWrapper({ url: "transaction" }),
    fetchWrapper({ url: "vendor" }),
  ]);
  const names = new Map(
    vendors.map((vendor) => [vendor.vendorID, vendor.vendorName]),
  );
  return transactions
    .filter((row) => row.accountID === accountID && row.transactionPending)
    .map((row) => ({
      row,
      transactionAmt: row.transactionAmt,
      name: names.get(row.vendorID) || row.transactionMemo || "A transaction",
    }));
}

/**
 * `account` is a row of GET /api/account/balance, read again by the panel's
 * loader after every change. `onChecked(message)` runs once the account is
 * saved as checked, and `onClose` closes the dialog.
 */
export default function AccountCheckDialog({ account, onChecked, onClose }) {
  const titleId = useId();
  const revalidator = useRevalidator();
  usePrivacyMode();
  useBackCloses(onClose);
  const isPhone = useMediaQuery((theme) => theme.breakpoints.down("sm"));
  const [differs, setDiffers] = useState(false);
  // A card that is owed on starts with the minus
  const [bankText, setBankText] = useState(account.balance < 0 ? "-" : "");
  // null while loading
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(null);

  const { accountID, accountName, balance } = account;
  useEffect(() => {
    if (!differs) return undefined;
    let isCurrent = true;
    readPending(accountID)
      .then((rows) => isCurrent && setPending(rows))
      // Without them there is just nothing to suggest
      .catch(() => isCurrent && setPending([]));
    return () => {
      isCurrent = false;
    };
  }, [differs, accountID]);

  const save = async (action, message) => {
    setBusy(true);
    setFailure(null);
    try {
      await action();
      onChecked(message);
    } catch (error) {
      setFailure(error.message);
      setBusy(false);
    } finally {
      // Also after a failure: what was still pending may be cleared by then
      revalidator.revalidate();
    }
  };
  const check = () =>
    save(() => markChecked(account), `${accountName} matches your bank 🎉`);

  const inApp = (
    <Typography variant="body2" sx={{ color: "text.secondary" }}>
      In the app
      {account.pendingBalance !== balance && ", without what is still pending"}
    </Typography>
  );

  return (
    <Dialog
      open
      fullWidth
      maxWidth="xs"
      onClose={busy ? undefined : onClose}
      aria-labelledby={titleId}
      // At the top of a phone, so the keyboard doesn't push it around
      sx={isPhone ? { "& .MuiDialog-container": { alignItems: "flex-start" } } : undefined}
    >
      <DialogTitle id={titleId}>
        {differs
          ? `What does your bank say for ${accountName}?`
          : `Does ${accountName} match your bank?`}
      </DialogTitle>
      <DialogContent>
        {failure && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {failure}
          </Alert>
        )}
        {differs ? (
          <Comparison
            account={account}
            inApp={inApp}
            bankText={bankText}
            onBankText={setBankText}
            pending={pending}
            busy={busy}
            onCheck={check}
            onCleared={(found) =>
              save(async () => {
                await clearTransactions(found.map(({ row }) => row));
                await markChecked(account);
              }, `${accountName} matches your bank 🎉`)
            }
            onCorrect={(difference) =>
              save(
                () => correctAndCheck(account, difference),
                `Correction of ${formatMoney(difference)} added. ${accountName} matches your bank now.`,
              )
            }
            onClose={onClose}
          />
        ) : (
          <>
            {inApp}
            <Typography
              sx={{ fontSize: "2rem", color: getCurrencyColour(balance) }}
            >
              {formatMoney(balance)}
            </Typography>
            <Typography variant="body2" sx={{ color: "text.secondary", mt: 1 }}>
              Look it up in your bank&rsquo;s app or on its site. For cash,
              count what&rsquo;s in your wallet.
            </Typography>
            <Typography variant="body2" sx={{ color: "text.secondary", mt: 1 }}>
              {checkedText(account.accountCheckedDate)}
              {account.accountCheckedDate &&
                ` (${shortDate(account.accountCheckedDate)})`}
            </Typography>
            <Actions>
              <Button
                variant="outlined"
                disabled={busy}
                onClick={() => setDiffers(true)}
              >
                No, it&rsquo;s different
              </Button>
              <Button variant="contained" loading={busy} onClick={check}>
                Yes, it matches
              </Button>
            </Actions>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

// The bank's balance beside the app's, and what to do about the difference
function Comparison({
  account,
  inApp,
  bankText,
  onBankText,
  pending,
  busy,
  onCheck,
  onCleared,
  onCorrect,
  onClose,
}) {
  const bankBalance = parseAmount(bankText);
  const isTyped = !Number.isNaN(bankBalance);
  const difference = isTyped ? differenceOf(bankBalance, account.balance) : 0;
  const matches = isTyped && difference === 0;
  const found = pending ? findCleared(pending, difference) : [];

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (matches && !busy) onCheck();
      }}
    >
      <AmountField
        label="Your bank says"
        value={bankText}
        onChange={onBankText}
        helperText={
          account.balance < 0 ? "For a card you owe on, below zero" : undefined
        }
        autoFocus
        sx={{ mt: 1, mb: 1 }}
      />
      <Line label={inApp} amount={account.balance} />
      {isTyped && !matches && (
        <Line label="Difference" amount={difference} colour="warning.main" />
      )}
      {matches && (
        <Alert severity="success" sx={{ mt: 1 }}>
          They&rsquo;re the same.
        </Alert>
      )}
      {found.length > 0 && (
        <Alert severity="warning" icon={false} sx={{ mt: 1 }}>
          {found.length === 1
            ? `${found[0].name}, ${shortDate(found[0].row.transactionDate)}, is still pending for exactly this amount. Has it gone through?`
            : `Your ${found.length} pending transactions add up to this. Have they all gone through?`}
          <Button
            variant="outlined"
            color="inherit"
            size="small"
            loading={busy}
            onClick={() => onCleared(found)}
            sx={{ display: "flex", mt: 1 }}
          >
            {found.length === 1
              ? "Yes, mark it cleared"
              : "Yes, mark them cleared"}
          </Button>
        </Alert>
      )}
      {isTyped && !matches && pending && (
        <Typography variant="body2" sx={{ color: "text.secondary", mt: 2 }}>
          {found.length === 0 &&
            "Look on Transactions for one that is missing, in twice or typed wrong. "}
          Can&rsquo;t find it? A correction of {formatMoney(difference)}{" "}
          {difference < 0 ? "comes out of" : "goes into"} Available to Budget.
        </Typography>
      )}
      <Actions>
        <Button disabled={busy} onClick={onClose}>
          Later
        </Button>
        {matches ? (
          <Button type="submit" variant="contained" loading={busy}>
            Mark as checked
          </Button>
        ) : (
          <Button
            variant="outlined"
            disabled={!isTyped || !pending}
            loading={busy}
            onClick={() => onCorrect(difference)}
          >
            Add correction
          </Button>
        )}
      </Actions>
    </form>
  );
}

const Line = ({ label, amount, colour }) => (
  <Box
    sx={{
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 2,
      py: 0.5,
    }}
  >
    {typeof label === "string" ? (
      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        {label}
      </Typography>
    ) : (
      label
    )}
    <Typography sx={{ color: colour }}>{formatMoney(amount)}</Typography>
  </Box>
);

const Actions = ({ children }) => (
  <Box
    sx={{
      display: "flex",
      flexWrap: "wrap",
      justifyContent: "flex-end",
      gap: 1,
      mt: 3,
    }}
  >
    {children}
  </Box>
);
