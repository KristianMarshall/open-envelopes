import {
  GridActionsCellItem,
  GridRowModes,
  useGridApiRef,
} from "@mui/x-data-grid";
import Grid from "@mui/material/Unstable_Grid2";
import { fetchWrapper } from "../../utils/api";
import { useLoaderData } from "react-router-dom";
import StripedDataGrid from "../../Components/StripedDataGrid";
import { Add, Delete } from "@mui/icons-material";
import { useEffect, useRef, useState } from "react";
import { dataGridCurrency } from "../../utils/common";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControl,
  InputAdornment,
  InputLabel,
  MenuItem,
  Select,
  TextField,
} from "@mui/material";

export function BudgetSettings() {
  const apiRef = useGridApiRef();
  const { categories = [], categoryGroups = [], timeOptions } = useLoaderData();

  const [openDeleteDialog, setOpenDeleteDialog] = useState(false);
  const [selectedRow, setSelectedRow] = useState();
  const [rowModesModel, setRowModesModel] = useState({});
  const [tableData, setTableData] = useState(categories);
  const nextCategoryID = useRef(categories.length);

  const [frequencyInput, setFrequencyInput] = useState("");
  const [paychequeInput, setPaychequeInput] = useState("");

  useEffect(() => {
    setTableData(categories);
  }, [categories]);

  function addCategory(catGroupID) {
    const newCategory = {
      id: nextCategoryID.current++,
      catGroupID,
      categoryBudget: 0,
      categoryName: "New Envelope",
      newRow: true,
    };

    const newRowIndex = tableData.findIndex(
      (row) => row.catGroupID === catGroupID && !row.header
    );

    setTableData(tableData.toSpliced(newRowIndex, 0, newCategory));

    setRowModesModel((oldModel) => ({
      ...oldModel,
      [newCategory.id]: {
        mode: GridRowModes.Edit,
        fieldToFocus: "categoryName",
      },
    }));
  }

  async function updateCategory(updatedRow) {
    const response = await fetchWrapper({
      method: updatedRow.newRow ? "POST" : "PATCH",
      url: "category",
      body: {
        categoryID: updatedRow.categoryID,
        categoryName: updatedRow.categoryName,
        categoryBudget: updatedRow.categoryBudget,
        categoryHidden: updatedRow.categoryHidden,
        catGroupID: updatedRow.catGroupID,
      },
    });

    if (updatedRow.newRow) {
      updatedRow.newRow = false;
      updatedRow.categoryID = response.insertId;
    }

    //TODO if catGroupID changed find new location to insert in the array
    setTableData(
      tableData.toSpliced(
        tableData.findIndex((row) => row.id === updatedRow.id),
        1,
        updatedRow
      )
    );
    return updatedRow;
  }

  async function updateHeader(updatedRow) {
    await fetchWrapper({
      method: updatedRow.newRow ? "POST" : "PATCH",
      url: "category/group",
      body: {
        catGroupName: updatedRow.categoryName,
        catGroupID: updatedRow.catGroupID,
      },
    });
    return updatedRow;
  }

  async function deleteCategory(row) {
    try {
      if (!row.newRow)
        await fetchWrapper({
          method: "DELETE",
          url: "category",
          body: { id: row.categoryID, moveBalance: row.moveBalance },
        });
      setTableData(
        tableData.toSpliced(
          tableData.findIndex((r) => r.id === row.id),
          1
        )
      );
    } catch (error) {
      if (error.errorCode === 10) {
        setSelectedRow(row);
        setOpenDeleteDialog(true);
      }
      console.log(error);
    }
  }

  const handleClose = () => {
    setSelectedRow(null);
    setOpenDeleteDialog(false);
  };

  const columns = [
    {
      field: "categoryName",
      headerName: "Envelope",
      type: "string",
      width: 170,
      editable: true,
      sortable: false,
    },
    {
      field: "categoryBudget",
      headerName: "Monthly Budget",
      type: "number",
      width: 130,
      sortable: false,
      editable: true,
      valueFormatter: dataGridCurrency,
    },
    {
      field: "catGroupID",
      headerName: "Category Group",
      type: "singleSelect",
      valueOptions: categoryGroups,
      getOptionValue: (value) => value.catGroupID,
      getOptionLabel: (value) => value.catGroupName,
      width: 130,
      sortable: false,
      editable: true,
      valueFormatter: () => {
        return "";
      },
    },
    {
      field: "categoryHidden",
      headerName: "Hidden",
      type: "boolean",
      sortable: false,
      width: 50,
      editable: true,
    },
    {
      field: "Actions",
      type: "actions",
      width: 45,
      getActions: (params) => {
        if (params.row.header)
          return [
            <GridActionsCellItem
              icon={<Add />}
              key="add"
              label="Envelope"
              onClick={() => addCategory(params.row.catGroupID)}
            />,
          ];
        else
          return [
            <GridActionsCellItem
              icon={<Delete />}
              key="delete"
              label="Delete"
              onClick={() => {
                deleteCategory(params.row);
              }}
            />,
          ];
      },
    },
  ];

  return (
    <>
      <Grid container spacing={2}>
        {/* 
    <Grid item xs={12}>
      <Typography variant="h3">Testing</Typography>
    </Grid> 
    */}
        <Grid item xs={12} md={2.5}>
          <h3>testing</h3>
          <p>result: ${(frequencyInput / 12) * paychequeInput}</p>
        </Grid>
        <Grid item xs={12} md={9.5}>
          <TextField
            id="pay-amount"
            label="Avg Paycheque"
            variant="filled"
            value={paychequeInput}
            onChange={(e) => setPaychequeInput(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">$</InputAdornment>
              ),
            }}
            inputProps={{
              type: "number",
              inputMode: "numeric",
            }}
          />
          <FormControl variant="filled" sx={{ mx: 1, minWidth: 120 }}>
            <InputLabel id="Frequency-select-label">Frequency</InputLabel>
            <Select
              labelId="frequency-select-label"
              id="frequency-select"
              value={frequencyInput}
              onChange={(e) => setFrequencyInput(e.target.value)}
            >
              {timeOptions.map((option) => (
                <MenuItem key={option.timeOpID} value={option.timeOpLength}>
                  {option.timeOpName}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
          <StripedDataGrid
            apiRef={apiRef}
            rows={tableData}
            columns={columns}
            //autoPageSize
            autoHeight
            density="compact"
            editMode="row"
            //checkboxSelection
            disableRowSelectionOnClick
            rowModesModel={rowModesModel}
            isCellEditable={(params) =>
              !params.row.header || params.field === "categoryName"
            }
            onRowModesModelChange={(newModel) => setRowModesModel(newModel)}
            processRowUpdate={(updatedRow, originalRow) => {
              if (JSON.stringify(updatedRow) !== JSON.stringify(originalRow)) {
                if (updatedRow.header) return updateHeader(updatedRow);
                else return updateCategory(updatedRow);
              } else return originalRow;
            }}
          />
        </Grid>
      </Grid>

      <Dialog
        open={openDeleteDialog}
        onClose={handleClose}
        aria-labelledby="alert-dialog-title"
        aria-describedby="alert-dialog-description"
      >
        <DialogTitle id="alert-dialog-title">
          {"Envelope is in use"}
        </DialogTitle>
        <DialogContent>
          <DialogContentText id="alert-dialog-description">
            This envelope cannot be deleted while it has a balance. If you wish
            to continue this balance will be moved into your &ldquo;Available to
            Budget&rdquo; envelope
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClose}>Cancel</Button>
          <Button
            onClick={() => {
              deleteCategory({ ...selectedRow, moveBalance: true });
              handleClose();
            }}
            autoFocus
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
