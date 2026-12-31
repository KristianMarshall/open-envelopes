// Imports a bank's CSV file into an account (docs/code/csv-import.md). Mounted
// by the Transactions page for one file, already chosen or dropped. The first
// file from a bank asks which account it is for; the next ones go straight to
// the last screen.
import { useEffect, useId, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  IconButton,
  MenuItem,
  TextField,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { Close } from "@mui/icons-material";
import { useLoaderData } from "react-router";
import useBackCloses from "../../../Hooks/useBackCloses";
import { usePrivacyMode } from "../../../Privacy/privacyMode";
import { importTransactions } from "../../../Undo/resources/transaction";
import { fetchWrapper } from "../../../utils/api";
import { parseAmount } from "../../../utils/amount";
import { countLimit } from "../../../utils/countLimit";
import AccountScreen from "./AccountScreen";
import CheckScreen from "./CheckScreen";
import ColumnsScreen from "./ColumnsScreen";
import { guessColumns, isComplete } from "./guessColumns";
import { fileShape, findKnown, pickAccount } from "./knownFile";
import { decodeFile, readCsv } from "./readCsv";
import { MAX_ROWS, importBody, matchRows, reviewImport } from "./reviewImport";
import { fileBalance, toRows } from "./toRows";

const NO_ANSWERS = { places: {}, envelopes: {}, included: {} };

// As the app shows them: without what is pending
const accountBalances = (transactions) => {
  const balances = {};
  for (const {
    accountID,
    transactionAmt,
    transactionPending,
  } of transactions) {
    if (transactionPending) continue;
    balances[accountID] =
      Math.round(((balances[accountID] ?? 0) + transactionAmt) * 100) / 100;
  }
  return balances;
};

// Reads the file and what the budget knows, and decides where to begin
async function openFile(file, accounts) {
  const parsed = readCsv(decodeFile(await file.arrayBuffer()));
  const [transactions, remembered] = await Promise.all([
    fetchWrapper({ url: "transaction" }),
    fetchWrapper({ url: "transaction/import" }),
  ]);
  const start = { parsed, transactions };
  const onlyAccount = accounts.length === 1 ? accounts[0].accountID : null;

  const known = findKnown(parsed, remembered);
  if (known.length > 0) {
    const [{ choices }] = known;
    const { rows } = toRows(parsed.rows, choices);
    const balances = accountBalances(transactions);
    const accountID =
      onlyAccount ??
      pickAccount(
        rows,
        fileBalance(rows),
        known.map((one) => one.accountID),
        accounts.map((account) => ({
          accountID: account.accountID,
          balance: balances[account.accountID] ?? 0,
          transactions: transactions.filter(
            (transaction) => transaction.accountID === account.accountID,
          ),
        })),
      );
    const own = known.find((one) => one.accountID === accountID);
    return { ...start, accountID, choices: own?.choices ?? choices };
  }

  const { choices, unsure } = guessColumns(parsed);
  return { ...start, accountID: onlyAccount, choices, fixColumns: unsure };
}

/**
 * @param {File} file
 * @param {Function} onImported - Called with the import's undo data and the
 *   account's name once it is saved
 */
export default function ImportDialog({ file, onImported, onClose }) {
  useBackCloses(onClose);
  const lookups = useLoaderData();
  const accounts = lookups.accounts.filter(
    (account) => account.endTransactionID === null,
  );
  const [opened, setOpened] = useState(null);
  const [failure, setFailure] = useState(null);

  // The accounts are read once: a refresh mustn't start the import over
  const [openAccounts] = useState(accounts);
  useEffect(() => {
    let current = true;
    openFile(file, openAccounts).then(
      (result) => current && setOpened(result),
      (error) => {
        if (!current) return;
        setFailure(error.message);
        if (error.limit) countLimit(error.limit);
      },
    );
    return () => {
      current = false;
    };
  }, [file, openAccounts]);

  if (opened && accounts.length > 0)
    return (
      <Import
        file={file}
        opened={opened}
        accounts={accounts}
        lookups={lookups}
        onImported={onImported}
        onClose={onClose}
      />
    );
  const message =
    accounts.length === 0
      ? "Add an account in Settings › Accounts first, for these transactions to go into."
      : failure;
  return (
    <ImportFrame title="Import transactions" onClose={onClose} fadesIn>
      {message ? (
        <Alert severity="error">{message}</Alert>
      ) : (
        <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
          <CircularProgress aria-label="Reading the file" />
        </Box>
      )}
    </ImportFrame>
  );
}

function Import({ file, opened, accounts, lookups, onImported, onClose }) {
  usePrivacyMode();
  const { parsed, transactions } = opened;
  const [accountID, setAccountID] = useState(opened.accountID);
  const [choices, setChoices] = useState(opened.choices);
  const [fixing, setFixing] = useState(Boolean(opened.fixColumns));
  const [answers, setAnswers] = useState(NO_ANSWERS);
  const [balanceText, setBalanceText] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(null);

  const { rows, errors } = useMemo(
    () => toRows(parsed.rows, choices),
    [parsed, choices],
  );
  const account = accounts.find((one) => one.accountID === accountID);
  const budget = useMemo(
    () => ({ ...lookups, transactions }),
    [lookups, transactions],
  );
  const matched = useMemo(
    () => (account ? matchRows(rows, account, budget) : []),
    [rows, account, budget],
  );

  // The answers are about these rows in this account
  const changeAccount = (id) => {
    setAccountID(id);
    setAnswers(NO_ANSWERS);
  };
  const changeChoices = (next) => {
    setChoices(next);
    setAnswers(NO_ANSWERS);
  };

  if (fixing) {
    const ready = isComplete(choices) && rows.length > 0;
    return (
      <ImportFrame
        title="Fix the columns"
        maxWidth="lg"
        onClose={onClose}
        actions={
          <>
            <Typography
              variant="body2"
              sx={{ color: "text.secondary", flex: 1 }}
            >
              Remembered for the next file like this one.
            </Typography>
            <Button
              variant="contained"
              size="large"
              disabled={!ready}
              onClick={() => setFixing(false)}
            >
              Done
            </Button>
          </>
        }
      >
        <ColumnsScreen
          parsed={parsed}
          choices={choices}
          errors={errors}
          onChange={changeChoices}
        />
      </ImportFrame>
    );
  }

  if (rows.length === 0)
    return (
      <ImportFrame title="Import transactions" onClose={onClose}>
        <Alert
          severity="error"
          action={
            <Button color="inherit" onClick={() => setFixing(true)}>
              Fix the columns
            </Button>
          }
        >
          No transactions could be read from this file.
        </Alert>
      </ImportFrame>
    );

  if (!account)
    return (
      <ImportFrame title="Import transactions" maxWidth="sm" onClose={onClose}>
        <AccountScreen
          fileName={file.name}
          rows={rows}
          accounts={accounts}
          balances={accountBalances(transactions)}
          onPick={changeAccount}
          onFixColumns={() => setFixing(true)}
        />
      </ImportFrame>
    );

  const typed = parseAmount(balanceText);
  const review = reviewImport(matched, account, transactions, {
    ...answers,
    balance: balanceText.trim() === "" || Number.isNaN(typed) ? null : typed,
  });

  const handleImport = async () => {
    setBusy(true);
    setFailure(null);
    try {
      const data = await importTransactions(
        importBody(review, accountID, { shape: fileShape(parsed), choices }),
      );
      onImported(data, account.accountName);
    } catch (error) {
      setFailure(error.message);
      setBusy(false);
    }
  };

  const { label, blocked } = importButton(review);
  return (
    <ImportFrame
      title="Add to"
      titleField={
        <TextField
          select
          variant="standard"
          value={accountID}
          onChange={(event) => changeAccount(event.target.value)}
          slotProps={{
            input: { disableUnderline: true },
            htmlInput: { "aria-label": "Account" },
          }}
          sx={{
            minWidth: 0,
            "& .MuiSelect-select": {
              // On the title's line
              lineHeight: 1.6,
              py: 0,
              fontSize: "1.25rem",
              fontWeight: 500,
              color: "primary.main",
            },
          }}
        >
          {accounts.map((one) => (
            <MenuItem key={one.accountID} value={one.accountID}>
              {one.accountName}
            </MenuItem>
          ))}
        </TextField>
      }
      onClose={busy ? undefined : onClose}
      actions={
        <Button
          variant="contained"
          size="large"
          disabled={blocked || busy}
          startIcon={busy ? <CircularProgress size={18} /> : undefined}
          onClick={handleImport}
          sx={{ minWidth: 280, flexGrow: { xs: 1, md: 0 } }}
        >
          {label}
        </Button>
      }
    >
      {failure && <Alert severity="error">{failure}</Alert>}
      <CheckScreen
        account={account}
        review={review}
        answers={answers}
        errors={errors}
        budget={budget}
        balanceText={balanceText}
        onBalanceText={setBalanceText}
        onAnswer={(changes) => setAnswers({ ...answers, ...changes })}
        onFixColumns={() => setFixing(true)}
      />
    </ImportFrame>
  );
}

// The button says what is left to do, or what it will do
function importButton({ added, left, asksBalance, newBalance }) {
  const blocked = (label) => ({ label, blocked: true });
  if (added.length === 0) return blocked("Nothing new to add");
  if (added.length > MAX_ROWS)
    return blocked(`At most ${MAX_ROWS} at a time: use fewer months`);
  if (asksBalance && !newBalance) return blocked("Enter the balance");
  if (left > 0)
    return blocked(`Choose ${left} more envelope${left === 1 ? "" : "s"}`);
  return {
    label: `Add ${added.length} transaction${added.length === 1 ? "" : "s"}`,
    blocked: false,
  };
}

// The dialog around every screen: full screen up to the Fold's inner one
function ImportFrame({
  title,
  titleField,
  maxWidth = "md",
  actions,
  // Only the first screen does: the others take its place
  fadesIn = false,
  onClose,
  children,
}) {
  const titleId = useId();
  const fullScreen = useMediaQuery((theme) => theme.breakpoints.down("md"));
  return (
    <Dialog
      open
      fullWidth
      fullScreen={fullScreen}
      maxWidth={maxWidth}
      transitionDuration={fadesIn ? undefined : 0}
      // Not on a click beside it: the answers would be lost
      onClose={(_event, reason) => reason !== "backdropClick" && onClose?.()}
      aria-labelledby={titleId}
      slotProps={{ paper: { sx: { borderRadius: fullScreen ? 0 : 3 } } }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1,
          pl: 3,
          pr: 1,
          minHeight: 60,
          borderBottom: 1,
          borderColor: "divider",
        }}
      >
        <Typography
          id={titleId}
          component="h2"
          variant="subtitle1"
          sx={{ fontSize: "1.25rem", fontWeight: 500, whiteSpace: "nowrap" }}
        >
          {title}
        </Typography>
        <Box sx={{ flex: 1, minWidth: 0 }}>{titleField}</Box>
        <IconButton aria-label="Close" onClick={onClose} disabled={!onClose}>
          <Close />
        </IconButton>
      </Box>
      <DialogContent>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
          {children}
        </Box>
      </DialogContent>
      {actions && (
        <DialogActions
          sx={{ px: 3, py: 1.5, borderTop: 1, borderColor: "divider" }}
        >
          {actions}
        </DialogActions>
      )}
    </Dialog>
  );
}
