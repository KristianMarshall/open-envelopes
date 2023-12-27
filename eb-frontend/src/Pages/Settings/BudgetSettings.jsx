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
import {
  currencyFormatter,
  dataGridCurrency,
  getCurrencyColour,
} from "../../utils/common";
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
  Typography,
} from "@mui/material";
import { Box, Stack } from "@mui/system";

export function BudgetSettings() {
  const apiRef = useGridApiRef();
  const {
    categories = [],
    categoryGroups = [],
    timeOptions,
    paycheque,
  } = useLoaderData();

  const [openDeleteDialog, setOpenDeleteDialog] = useState(false);
  const [selectedRow, setSelectedRow] = useState();
  const [rowModesModel, setRowModesModel] = useState({});
  const [tableData, setTableData] = useState(categories);
  const nextCategoryID = useRef(categories.length);

  const [frequencyInput, setFrequencyInput] = useState(
    timeOptions.find((option) => option.timeOpID === paycheque.timeOpID)
      ?.timeOpLength || ""
  );
  const [paychequeInput, setPaychequeInput] = useState(
    paycheque.categoryBudget || ""
  );

  const monthlyIncome = (frequencyInput / 12) * paychequeInput;
  const totalBudgeted = tableData.reduce(
    (acc, row) => (row?.categoryBudget || 0) + acc,
    0
  );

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

  async function apiCallUpdateCategory(updatedRow) {
    const response = await fetchWrapper({
      method: updatedRow.newRow ? "POST" : "PATCH",
      url: "category",
      body: {
        categoryID: updatedRow.categoryID,
        categoryName: updatedRow.categoryName,
        categoryBudget: updatedRow.categoryBudget,
        categoryHidden: updatedRow.categoryHidden,
        catGroupID: updatedRow.catGroupID,
        timeOpID: updatedRow.timeOpID,
      },
    });
    return response;
  }

  async function updateCategory(updatedRow) {
    const response = await apiCallUpdateCategory(updatedRow);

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
      <Grid container spacing={2} direction={"row-reverse"}>
        <Grid item xs={12} md={2.5}>
          <Stack
            spacing={2}
            sx={{
              position: "sticky",
              top: "100px",
              zIndex: "speedDial-5",
              backgroundColor: "background.default",
            }}
          >
            <Box>
              <Typography variant="h5">To Allocate in Budget</Typography>
              <Typography
                variant="h6"
                sx={{
                  color: getCurrencyColour(monthlyIncome - totalBudgeted),
                  fontWeight: "bold",
                }}
              >
                {currencyFormatter.format(monthlyIncome - totalBudgeted)}
              </Typography>
            </Box>
            <div>
              <Typography variant="h5">Monthly Income</Typography>
              <Typography
                variant="h6"
                sx={{
                  color: getCurrencyColour(monthlyIncome),
                  fontWeight: "bold",
                }}
              >
                {currencyFormatter.format(monthlyIncome)}
              </Typography>
            </div>

            <TextField
              id="pay-amount"
              label="Avg Paycheque"
              variant="filled"
              fullWidth
              value={paychequeInput}
              onChange={(e) => setPaychequeInput(e.target.value)}
              onBlur={(e) =>
                apiCallUpdateCategory({
                  categoryID: 1, //Available to budget ie paycheque
                  categoryBudget: e.target.value,
                })
              }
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
            <FormControl variant="filled" fullWidth>
              <InputLabel id="Frequency-select-label">Frequency</InputLabel>
              <Select
                labelId="frequency-select-label"
                id="frequency-select"
                value={frequencyInput}
                fullWidth
                onChange={(e) => {
                  setFrequencyInput(e.target.value);
                  apiCallUpdateCategory({
                    categoryID: 1, //Available to budget ie paycheque
                    timeOpID: timeOptions.find(
                      (option) => option.timeOpLength === e.target.value
                    ).timeOpID,
                  });
                }}
              >
                {timeOptions.map((option) => (
                  <MenuItem key={option.timeOpID} value={option.timeOpLength}>
                    {option.timeOpName}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Stack>
        </Grid>
        <Grid item xs={12} md={9.5}>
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
