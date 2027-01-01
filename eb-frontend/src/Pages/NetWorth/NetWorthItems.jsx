import { use, useState } from "react";
import { useLoaderData, useRevalidator } from "react-router";
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControlLabel,
  IconButton,
  InputAdornment,
  Stack,
  Switch,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import { Calculate, Delete } from "@mui/icons-material";
import { StateContext } from "../../Context";
import LoanDialog from "../../Components/LoanDialog";
import { fetchWrapper } from "../../utils/api";
import { changesOf } from "../../Undo/undoResources";
import { push } from "../../Undo/undoStack";

// Records a saved change in the undo history (the top bar). The dialog isn't a
// grid, so the loaders' revalidation after an undo is what shows the result.
const record = (resource, kind, entry) =>
  push({ resource, kind, data: { entries: [entry] } });

function TypeToggle({ label, value, onChange, disabled }) {
  return (
    <ToggleButtonGroup
      exclusive
      size="small"
      color="primary"
      value={value}
      disabled={disabled}
      aria-label={label}
      // Pressing the selected type again would deselect it
      onChange={(_event, newValue) => newValue && onChange(newValue)}
    >
      <ToggleButton value="asset">Asset</ToggleButton>
      <ToggleButton value="liability">Liability</ToggleButton>
    </ToggleButtonGroup>
  );
}

function ItemRow({ item, isLoan, onChange, onDelete, onLoan }) {
  const [name, setName] = useState(item.netWorthCatName);

  const loanLabel = isLoan ? "Edit loan" : "Work out its balance";

  const commitName = () => {
    const trimmedName = name.trim();
    if (trimmedName === "") setName(item.netWorthCatName);
    else if (trimmedName !== item.netWorthCatName)
      onChange({ netWorthCatName: trimmedName });
  };

  return (
    <Stack
      role="group"
      aria-label={item.netWorthCatName}
      direction="row"
      sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}
    >
      <TextField
        size="small"
        value={name}
        onChange={(event) => setName(event.target.value)}
        onBlur={commitName}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.target.blur();
        }}
        slotProps={{
          htmlInput: { "aria-label": "Name", maxLength: 255 },
          input: {
            endAdornment: item.netWorthCatType === "liability" && (
              <InputAdornment position="end">
                <Tooltip title={loanLabel}>
                  <IconButton
                    edge="end"
                    aria-label={`${loanLabel}: ${item.netWorthCatName}`}
                    color={isLoan ? "primary" : "default"}
                    onClick={onLoan}
                  >
                    <Calculate />
                  </IconButton>
                </Tooltip>
              </InputAdornment>
            ),
          },
        }}
        sx={{ flex: "1 1 10rem", minWidth: 0 }}
      />
      {/* Wraps below the name as one line on a narrow screen */}
      <Stack direction="row" sx={{ alignItems: "center", gap: 1 }}>
        <TypeToggle
          label="Type"
          value={item.netWorthCatType}
          // A loan is money owed
          disabled={isLoan}
          onChange={(netWorthCatType) => onChange({ netWorthCatType })}
        />
        <FormControlLabel
          sx={{ mx: 0 }}
          control={
            <Switch
              checked={Boolean(item.netWorthCatHidden)}
              onChange={(event) =>
                onChange({ netWorthCatHidden: event.target.checked })
              }
            />
          }
          label="Hidden"
        />
        <IconButton
          aria-label={`Delete ${item.netWorthCatName}`}
          onClick={onDelete}
        >
          <Delete />
        </IconButton>
      </Stack>
    </Stack>
  );
}

/**
 * What counts in net worth: which budget accounts, and the assets and
 * liabilities entered by hand. Changes save as they are made. It shows a change
 * straight away and the loader data catches up once the page revalidates. Used
 * by the Net Worth page's settings dialog and Settings > Net Worth, so both
 * need a loader with `netWorthCategories`, `accounts` and `loans`.
 */
export default function NetWorthItems() {
  const { netWorthCategories, accounts, loans } = useLoaderData();
  const { revalidate } = useRevalidator();
  const { setSnackbar } = use(StateContext);

  // Changes made here that the loader data doesn't show yet, by record key
  const [overrides, setOverrides] = useState({});
  const [loaderData, setLoaderData] = useState({
    netWorthCategories,
    accounts,
  });
  if (
    loaderData.netWorthCategories !== netWorthCategories ||
    loaderData.accounts !== accounts
  ) {
    setLoaderData({ netWorthCategories, accounts });
    setOverrides({});
  }

  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState("asset");
  const [itemToDelete, setItemToDelete] = useState(null);
  // The liability whose loan dialog is open
  const [loanItem, setLoanItem] = useState(null);
  const loanOf = (item) =>
    loans.find((loan) => loan.netWorthCatID === item.netWorthCatID);

  const withOverrides = (record, key) => ({ ...record, ...overrides[key] });

  const items = netWorthCategories
    .map((category) =>
      withOverrides(category, `item-${category.netWorthCatID}`),
    )
    .filter((category) => !category.netWorthCatDeleted);

  // Saves a change, showing it from `override` meanwhile. Resolves to the
  // response, or undefined (after a snackbar) when the change fails.
  async function save({ method, url, body, key, override }) {
    if (key)
      setOverrides((current) => ({
        ...current,
        [key]: { ...current[key], ...override },
      }));
    try {
      const response = await fetchWrapper({ method, url, body });
      revalidate();
      return response;
    } catch (error) {
      if (key)
        setOverrides((current) => {
          const reverted = { ...current };
          delete reverted[key];
          return reverted;
        });
      setSnackbar({ severity: "error", children: error.message });
    }
  }

  async function updateAccount(account, accountInNetWorth) {
    const key = `account-${account.accountID}`;
    const before = {
      accountID: account.accountID,
      accountInNetWorth: Boolean(withOverrides(account, key).accountInNetWorth),
    };
    const saved = { ...before, accountInNetWorth };
    const response = await save({
      method: "PATCH",
      url: "account",
      body: saved,
      key,
      override: { accountInNetWorth },
    });
    if (response)
      record("accountNetWorth", "edit", {
        id: account.accountID,
        row: saved,
        changes: changesOf("accountNetWorth", saved, before),
      });
  }

  async function updateItem(item, changes) {
    const response = await save({
      method: "PATCH",
      url: "networth/category",
      body: { netWorthCatID: item.netWorthCatID, ...changes },
      key: `item-${item.netWorthCatID}`,
      override: changes,
    });
    const saved = { ...item, ...changes };
    if (response)
      record("netWorthCategory", "edit", {
        id: item.netWorthCatID,
        row: saved,
        changes: changesOf("netWorthCategory", saved, item),
      });
  }

  async function addItem() {
    const name = newName.trim();
    if (name === "") return;
    const response = await save({
      method: "POST",
      url: "networth/category",
      body: { netWorthCatName: name, netWorthCatType: newType },
    });
    if (!response) return;
    setNewName("");
    record("netWorthCategory", "create", {
      id: response.insertId,
      index: -1,
      row: {
        netWorthCatID: response.insertId,
        netWorthCatName: name,
        netWorthCatType: newType,
        netWorthCatHidden: 0,
        netWorthCatDeleted: 0,
      },
    });
  }

  async function deleteItem() {
    const item = itemToDelete;
    setItemToDelete(null);
    const response = await save({
      method: "DELETE",
      url: "networth/category",
      body: { id: item.netWorthCatID },
      key: `item-${item.netWorthCatID}`,
      override: { netWorthCatDeleted: true },
    });
    if (response)
      record("netWorthCategory", "delete", {
        id: item.netWorthCatID,
        index: -1,
        row: item,
      });
  }

  return (
    <>
      <Stack spacing={3}>
        <Box component="section" aria-labelledby="net-worth-accounts-title">
          <Typography
            id="net-worth-accounts-title"
            variant="h6"
            component="h3"
          >
            Budget accounts
          </Typography>
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            Included automatically at their balance at the end of each
            month. Switch off any account to leave it out of net worth.
          </Typography>
          <Stack>
            {accounts.map((account) => (
              <FormControlLabel
                key={account.accountID}
                control={
                  <Switch
                    checked={Boolean(
                      withOverrides(account, `account-${account.accountID}`)
                        .accountInNetWorth,
                    )}
                    onChange={(event) =>
                      updateAccount(account, event.target.checked)
                    }
                  />
                }
                label={
                  account.endTransactionID
                    ? `${account.accountName} (closed)`
                    : account.accountName
                }
              />
            ))}
          </Stack>
        </Box>
        <Box component="section" aria-labelledby="net-worth-items-title">
          <Typography
            id="net-worth-items-title"
            variant="h6"
            component="h3"
          >
            Assets and liabilities
          </Typography>
          <Typography
            variant="body2"
            sx={{ color: "text.secondary", mb: 1.5 }}
          >
            Each keeps the value of its latest entry until you add a newer
            one. Enter 0 when something is sold or paid off. Hidden items
            still count, but are left out of the list when you add an
            entry.
          </Typography>
          <Stack spacing={1.5}>
            {items.map((item) => (
              <ItemRow
                key={`${item.netWorthCatID}-${item.netWorthCatName}`}
                item={item}
                isLoan={Boolean(loanOf(item))}
                onLoan={() => setLoanItem(item)}
                onChange={(changes) => updateItem(item, changes)}
                onDelete={() => setItemToDelete(item)}
              />
            ))}
            <Stack
              component="form"
              role="group"
              aria-label="Add an asset or liability"
              direction="row"
              sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}
              onSubmit={(event) => {
                event.preventDefault();
                addItem();
              }}
            >
              <TextField
                size="small"
                placeholder="New asset or liability"
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                slotProps={{
                  htmlInput: { "aria-label": "New name", maxLength: 255 },
                }}
                sx={{ flex: "1 1 10rem", minWidth: 0 }}
              />
              <TypeToggle
                label="New type"
                value={newType}
                onChange={setNewType}
              />
              <Button type="submit" disabled={newName.trim() === ""}>
                Add
              </Button>
            </Stack>
          </Stack>
        </Box>
      </Stack>
      {loanItem && (
        <LoanDialog
          loan={loanOf(loanItem)}
          item={loanItem}
          onSaved={() => revalidate()}
          onClose={() => setLoanItem(null)}
        />
      )}
      <Dialog
        open={itemToDelete !== null}
        onClose={() => setItemToDelete(null)}
        aria-labelledby="net-worth-delete-title"
      >
        <DialogTitle id="net-worth-delete-title">
          Delete {itemToDelete?.netWorthCatName}?
        </DialogTitle>
        <DialogContent>
          <DialogContentText>
            It and its entries will no longer be listed or counted in net
            worth.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setItemToDelete(null)}>Cancel</Button>
          <Button onClick={deleteItem} color="error" autoFocus>
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
