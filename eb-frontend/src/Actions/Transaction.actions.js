import { DateTime } from "luxon";
import { fetchWrapper } from "../utils/api";
import { buildMap } from "../utils/common";
import { fetchCategories } from "./Category.actions";

export const actionTypes = {
  TRANSACTION_FETCHING: "TRANSACTION_FETCHING",
  TRANSACTION_FETCHED: "TRANSACTION_FETCHED",
  TRANSACTION_CREATED: "TRANSACTION_CREATED",
  TRANSACTION_UPDATED: "TRANSACTION_UPDATED",
  TRANSACTION_DELETED: "TRANSACTION_DELETED",
};

export const fetchTransactions = () => async (dispatch) => {
  dispatch({ type: actionTypes.TRANSACTION_FETCHING });
  fetchCategories()(dispatch);

  const [transactions, accounts, vendors] = await Promise.all([
    fetchWrapper({ url: "transaction" }),
    fetchWrapper({ url: "account" }),
    fetchWrapper({ url: "vendor" }),
  ]);

  const accountMap = buildMap(accounts, "accountID");
  const vendorMap = buildMap(vendors, "vendorID");

  dispatch({
    type: actionTypes.TRANSACTION_FETCHED,
    payload: {
      transactions,
      accounts,
      accountMap,
      vendors,
      vendorMap,
    },
  });
};

export const addTransaction = (transaction) => async (dispatch) => {
  const response = await fetchWrapper({
    method: "POST",
    url: "transaction",
    body: {
      ...transaction,
      transactionDate:
        transaction.transactionDate instanceof DateTime
          ? transaction.transactionDate.toISODate()
          : transaction.transactionDate,
      vendorID: transaction.vendorID || undefined,
      newRow: undefined,
      transactionID: undefined,
    },
  });

  dispatch({
    type: actionTypes.TRANSACTION_CREATED,
    payload: {
      ...transaction,
      transactionID: response.insertId,
      newRow: false,
    },
  });

  return response.insertId;
};

export const updateTransaction =
  (updatedTransaction, originalTransaction) => async (dispatch) => {
    fetchWrapper({
      method: "PATCH",
      url: "transaction",
      body: {
        ...updatedTransaction,
        vendorID: updatedTransaction.vendorID || undefined,
        transactionDate:
          updatedTransaction.transactionDate instanceof DateTime
            ? updatedTransaction.transactionDate.toISODate()
            : updatedTransaction.transactionDate,
        newRow: undefined,
      },
    }).catch((e) => {
      console.error(e);
      //TODO decide if this is a good idea
      //revert changes
      dispatch({
        type: actionTypes.TRANSACTION_UPDATED,
        payload: { update: originalTransaction, original: updatedTransaction },
      });
    });

    dispatch({
      type: actionTypes.TRANSACTION_UPDATED,
      payload: { update: updatedTransaction, original: originalTransaction },
    });
  };

export const deleteTransaction = (transaction) => async (dispatch) => {
  if (!transaction.newRow)
    await fetchWrapper({
      method: "DELETE",
      url: "transaction",
      body: { id: transaction.transactionID },
    });

  dispatch({
    type: actionTypes.TRANSACTION_DELETED,
    payload: { ...transaction },
  });
};
