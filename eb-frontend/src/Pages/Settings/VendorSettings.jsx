import { useLoaderData, useRevalidator } from "react-router";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { use, useRef, useState } from "react";
import { fetchWrapper } from "../../utils/api";
import {
  GridActionsCell,
  GridActionsCellItem,
  Toolbar,
  useGridApiRef,
} from "#mui-x/dataGrid";
import { Add, Delete } from "@mui/icons-material";
import DataGridQuickFilter from "../../Components/DataGridQuickFilter";
import ToolbarActionButton from "../../Components/ToolbarActionButton";
import UndoRedoButtons from "../../Components/UndoRedoButtons";
import { useGridRowHistory } from "#mui-x/gridHistory";
import { StateContext } from "../../Context";
import useSSEvents from "../../Hooks/useSSEvents";

// Undo/redo save through these. A deleted vendor comes back under its old ID,
// which transactions reference
function saveVendor(row) {
  return fetchWrapper({
    method: "PATCH",
    url: "vendor",
    body: { vendorID: row.vendorID, vendorName: row.vendorName },
  });
}

function restoreVendor(row) {
  return fetchWrapper({
    method: "POST",
    url: "vendor",
    body: { vendorID: row.vendorID, vendorName: row.vendorName },
  });
}

function removeVendor(row) {
  return fetchWrapper({
    method: "DELETE",
    url: "vendor",
    body: { vendorID: row.vendorID },
  });
}

// Another session's undo brought a deleted vendor back: the full row comes
// from the server
async function fetchVendorRow(vendorID) {
  const vendors = await fetchWrapper({ url: "vendor" });
  return vendors.find((row) => row.vendorID === vendorID && !row.vendorDeleted);
}

function TableToolbar({ addVendor }) {
  return (
    <Toolbar sx={{ justifyContent: "flex-end", gap: 2 }}>
      <UndoRedoButtons />
      <ToolbarActionButton label="Add Vendor" Icon={Add} onClick={addVendor} />
      <DataGridQuickFilter
        label="Search vendors"
        clearLabel="Clear vendor search"
      />
    </Toolbar>
  );
}

export function VendorSettings() {
  const { vendors: loadedVendors = [] } = useLoaderData();
  // Rows come from the loader once; see AccountSettings
  const [vendors] = useState(loadedVendors);
  const apiRef = useGridApiRef();
  // A vendor that transactions use is only marked deleted, not removed
  useSSEvents(apiRef, "vendor", "vendorID", {
    isRemoved: (data) => Boolean(data.vendorDeleted),
    fetchRow: fetchVendorRow,
  });
  const revalidator = useRevalidator();
  const { setSnackbar } = use(StateContext);
  // Undo/redo: renames, added vendors and deleted vendors
  const history = useGridRowHistory(apiRef, {
    getRowId: (row) => row.vendorID,
    isNewRow: (row) => Boolean(row.newRow),
    ignoreFields: ["newRow"],
    save: saveVendor,
    restore: restoreVendor,
    remove: removeVendor,
    onChange: () => revalidator.revalidate(),
    onError: (error) =>
      setSnackbar({ children: error.message, severity: "error" }),
  });
  const nextVendorIDRef = useRef(0);

  function addVendor() {
    let newRow = {
      vendorID: nextVendorIDRef.current--,
      newRow: true,
    };
    apiRef.current.updateRows([newRow]);
    apiRef.current.startRowEditMode({
      id: newRow.vendorID,
      fieldToFocus: "vendorName",
    });
  }

  async function updateVendor(updatedRow) {
    const response = await fetchWrapper({
      method: updatedRow.newRow ? "POST" : "PATCH",
      url: "vendor",
      body: {
        ...updatedRow,
        vendorID: updatedRow.newRow ? undefined : updatedRow.vendorID,
        newRow: undefined,
      },
    });

    if (updatedRow.newRow) {
      updatedRow.newRow = false;
      apiRef.current.updateRows([
        { vendorID: updatedRow.vendorID, _action: "delete" },
      ]);
      updatedRow.vendorID = response.insertId;
      // The grid keeps its own rows, so add the saved row under its new ID
      apiRef.current.updateRows([{ ...updatedRow }]);
    }

    return updatedRow;
  }

  async function deleteVendor(row) {
    try {
      if (!row.newRow) await removeVendor(row);
      history.recordDelete(row);
      apiRef.current.updateRows([
        { vendorID: row.vendorID, _action: "delete" },
      ]);
    } catch (error) {
      console.warn(error);
    }
  }

  const columns = [
    {
      field: "vendorName",
      headerName: "Vendor Name",
      type: "string",
      flex: 1,
      minWidth: 150,
      editable: true,
      sortable: false,
      preProcessEditCellProps: (params) => {
        const hasError = params.props.value === "";
        return { ...params.props, error: hasError };
      },
    },
    {
      field: "newRow",
      headerName: "New Row",
      type: "boolean",
      width: 50,
      editable: false,
    },
    {
      field: "Actions",
      type: "actions",
      width: 45,
      renderCell: (params) => (
        <GridActionsCell {...params}>
          <GridActionsCellItem
            icon={<Delete />}
            label="Delete"
            onClick={() => {
              deleteVendor(params.row);
            }}
          />
        </GridActionsCell>
      ),
    },
  ];

  return (
    <StripedDataGrid
      apiRef={apiRef}
      rows={vendors}
      columns={columns}
      getRowId={(row) => row.vendorID}
      editMode="row"
      //checkboxSelection
      autoPageSize
      disableRowSelectionOnClick
      showToolbar
      slots={{ toolbar: TableToolbar }}
      slotProps={{ toolbar: { addVendor } }}
      historyEventHandlers={history.historyEventHandlers}
      processRowUpdate={async (updatedRow, originalRow) => {
        if (JSON.stringify(updatedRow) !== JSON.stringify(originalRow)) {
          const savedRow = await updateVendor(updatedRow);
          history.recordSave(savedRow, originalRow);
          return savedRow;
        } else return originalRow;
      }}
      initialState={{
        sorting: {
          sortModel: [{ field: "newRow", sort: "desc" }],
        },
        columns: {
          columnVisibilityModel: {
            newRow: false,
          },
        },
      }}
    />
  );
}
