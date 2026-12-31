// An "Add" button for a page without the transactions grid (the Dashboard): it
// opens the same dialog as Transactions does on a phone.
import { Add } from "@mui/icons-material";
import { Button } from "@mui/material";
import { use, useState } from "react";
import { useRevalidator } from "react-router";
import { StateContext } from "../../Context";
import { AT_END } from "../../Undo/undoResources";
import { push } from "../../Undo/undoStack";
import useFillEnvelopes from "../CatTransfer/useFillEnvelopes";
import TransactionEditDialog from "./TransactionEditDialog";
import { lookupsLoader, rowsLoader } from "./loaders";

/**
 * `label` is the button's text, and `initialCategoryID` the envelope the new
 * transaction starts with (an envelope's own dialog).
 */
export default function AddTransactionButton({
  label = "Add",
  initialCategoryID,
  sx,
}) {
  const revalidator = useRevalidator();
  const { setSnackbar } = use(StateContext);
  // A paycheque asks whether to fill the envelopes
  const { offerFill, fillDialog } = useFillEnvelopes();
  const [loading, setLoading] = useState(false);
  // What the dialog needs, fetched when it is opened; null = closed
  const [data, setData] = useState(null);

  const open = async () => {
    setLoading(true);
    try {
      const [lookups, transactions] = await Promise.all([
        lookupsLoader(),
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
  const recordAdded = (rows) => {
    push({
      resource: "transaction",
      kind: "create",
      data: {
        entries: rows.map((row) => ({ id: row.gridRowID, index: AT_END, row })),
      },
    });
    offerFill(rows);
  };

  return (
    <>
      <Button
        variant="contained"
        startIcon={<Add />}
        aria-label={label === "Add" ? "Add transaction" : undefined}
        sx={sx}
        loading={loading}
        loadingPosition="start"
        onClick={open}
      >
        {label}
      </Button>
      {data && (
        <TransactionEditDialog
          row={null}
          initialValues={{ categoryID: initialCategoryID }}
          {...data}
          onAdded={recordAdded}
          onChange={() => revalidator.revalidate()}
          onClose={() => setData(null)}
        />
      )}
      {fillDialog}
    </>
  );
}
