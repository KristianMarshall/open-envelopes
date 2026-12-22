// An "Add" button for a page without the transactions grid (the Dashboard): it
// opens the same dialog as Transactions does on a phone.
import { Add } from "@mui/icons-material";
import { Button } from "@mui/material";
import { use, useState } from "react";
import { useRevalidator } from "react-router";
import { StateContext } from "../../Context";
import { AT_END } from "../../Undo/undoResources";
import { push } from "../../Undo/undoStack";
import TransactionEditDialog from "./TransactionEditDialog";
import { loader, rowsLoader } from "./loaders";

export default function AddTransactionButton() {
  const revalidator = useRevalidator();
  const { setSnackbar } = use(StateContext);
  const [loading, setLoading] = useState(false);
  // What the dialog needs, fetched when it is opened; null = closed
  const [data, setData] = useState(null);

  const open = async () => {
    setLoading(true);
    try {
      const [lookups, transactions] = await Promise.all([
        loader(),
        rowsLoader(),
      ]);
      setData({ lookups, transactions });
    } catch (error) {
      setSnackbar({ children: error.message, severity: "error" });
    } finally {
      setLoading(false);
    }
  };

  // No grid shows the rows here, so the step goes to the history directly
  const recordAdded = (rows) =>
    push({
      resource: "transaction",
      kind: "create",
      data: {
        entries: rows.map((row) => ({ id: row.gridRowID, index: AT_END, row })),
      },
    });

  return (
    <>
      <Button
        variant="contained"
        startIcon={<Add />}
        aria-label="Add transaction"
        loading={loading}
        loadingPosition="start"
        onClick={open}
      >
        Add
      </Button>
      {data && (
        <TransactionEditDialog
          row={null}
          {...data}
          onAdded={recordAdded}
          onChange={() => revalidator.revalidate()}
          onClose={() => setData(null)}
        />
      )}
    </>
  );
}
