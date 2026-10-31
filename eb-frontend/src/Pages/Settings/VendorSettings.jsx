import { useLoaderData } from "react-router-dom";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { useRef } from "react";
import { Button } from "@mui/material";
import { fetchWrapper } from "../../utils/api";
import {
  GridActionsCell,
  GridActionsCellItem,
  Toolbar,
  ToolbarButton,
  useGridApiRef,
} from "@mui/x-data-grid";
import { Add, Delete } from "@mui/icons-material";
import DataGridQuickFilter from "../../Components/DataGridQuickFilter";

function TableToolbar({ addVendor }) {
  return (
    <Toolbar sx={{ justifyContent: "flex-end", gap: 2 }}>
      <ToolbarButton
        render={(props) => (
          <Button
            {...props}
            startIcon={<Add />}
            onClick={(event) => {
              props.onClick?.(event);
              addVendor();
            }}
          >
            Add Vendor
          </Button>
        )}
      />
      <DataGridQuickFilter
        label="Search vendors"
        clearLabel="Clear vendor search"
      />
    </Toolbar>
  );
}

export function VendorSettings() {
  const { vendors = [] } = useLoaderData();
  const apiRef = useGridApiRef();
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
    }

    return updatedRow;
  }

  async function deleteVendor(row) {
    try {
      if (!row.newRow)
        await fetchWrapper({
          method: "DELETE",
          url: "vendor",
          body: { vendorID: row.vendorID },
        });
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
      width: 150,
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
      density="compact"
      editMode="row"
      //checkboxSelection
      autoPageSize
      disableRowSelectionOnClick
      showToolbar
      slots={{ toolbar: TableToolbar }}
      slotProps={{ toolbar: { addVendor } }}
      processRowUpdate={(updatedRow, originalRow) => {
        if (JSON.stringify(updatedRow) !== JSON.stringify(originalRow)) {
          return updateVendor(updatedRow);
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
