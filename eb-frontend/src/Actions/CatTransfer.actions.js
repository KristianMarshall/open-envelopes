import { fetchWrapper } from "../utils/api";
import { fetchCategories } from "./Category.actions";

export const actionTypes = {
  CAT_TRANSFER_FETCHING: "CAT_TRANSFER_FETCHING",
  CAT_TRANSFER_FETCHED: "CAT_TRANSFER_FETCHED",
  CAT_TRANSFER_CREATED: "CAT_TRANSFER_CREATED",
  CAT_TRANSFER_UPDATED: "CAT_TRANSFER_UPDATED",
  CAT_TRANSFER_DELETED: "CAT_TRANSFER_DELETED",
};

export const fetchCatTransfers = () => async (dispatch) => {
  dispatch({ type: actionTypes.CAT_TRANSFER_FETCHING });

  fetchCategories()(dispatch);

  const [catTransfer, pendingAutoTransfer] = await Promise.all([
    fetchWrapper({ url: "envelope-transfer" }),
    fetchWrapper({ url: "envelope-transfer/autoTransfer" }),
  ]);

  const autoTransferTotal = pendingAutoTransfer.reduce(
    (total, transfer) => total + transfer.catTranAmt,
    0
  );

  dispatch({
    type: actionTypes.CAT_TRANSFER_FETCHED,
    payload: {
      catTransfer,
      autoTransferTotal,
    },
  });
};

export const addCatTransfer = (catTransfer) => async (dispatch) => {
  const response = await fetchWrapper({
    method: "POST",
    url: "envelope-transfer",
    body: {
      ...catTransfer,
      catTranDate: catTransfer.catTranDate.toISODate(),
      newRow: undefined,
      catTranID: undefined,
    },
  });

  dispatch({
    type: actionTypes.CAT_TRANSFER_CREATED,
    payload: {
      ...catTransfer,
      catTranID: response.insertId,
    },
  });

  return response.insertId;
};

export const updateCatTransfer =
  (updatedCatTran, originalCatTran) => async (dispatch) => {
    await fetchWrapper({
      method: "PATCH",
      url: "envelope-transfer",
      body: {
        ...updatedCatTran,
        catTranDate: updatedCatTran.catTranDate.toISODate(),
        newRow: undefined,
      },
    });

    dispatch({
      type: actionTypes.CAT_TRANSFER_UPDATED,
      payload: { update: updatedCatTran, original: originalCatTran },
    });
  };

export const deleteCatTransfer = (catTransfer) => async (dispatch) => {
  if (!catTransfer.newRow) {
    fetchWrapper({
      method: "DELETE",
      url: "envelope-transfer",
      body: { id: catTransfer.catTranID },
    }).catch((e) => {
      console.error(e);
      //TODO decide if this is a good idea
      //revert changes
      dispatch({
        type: actionTypes.CAT_TRANSFER_CREATED,
        payload: catTransfer,
      });
    });
  }

  dispatch({
    type: actionTypes.CAT_TRANSFER_DELETED,
    payload: catTransfer,
  });
};
