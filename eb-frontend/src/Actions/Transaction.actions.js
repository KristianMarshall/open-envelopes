import { DateTime } from "luxon";
import { fetchWrapper } from "../utils/api";
import { buildMap } from "../utils/common";

export const actionTypes = {
  TRANSACTION_FETCHING: "TRANSACTION_FETCHING",
  TRANSACTION_FETCHED: "TRANSACTION_FETCHED",
  TRANSACTION_CREATED: "TRANSACTION_CREATED",
  TRANSACTION_UPDATED: "TRANSACTION_UPDATED",
  TRANSACTION_DELETED: "TRANSACTION_DELETED",
};

export const fetchTransactions = () => async (dispatch) => {
  dispatch({ type: actionTypes.TRANSACTION_FETCHING });

  const [transactions, accounts, categories, vendors, categoryGroups] =
    await Promise.all([
      fetchWrapper({ url: "transaction" }),
      fetchWrapper({ url: "account" }),
      fetchWrapper({ url: "category" }),
      fetchWrapper({ url: "vendor" }),
      fetchWrapper({ url: "category/group" }),
    ]);

  const categoryMap = buildMap(categories, "categoryID");
  const categoryGroupMap = buildMap(categoryGroups, "catGroupID");
  const accountMap = buildMap(accounts, "accountID");
  const vendorMap = buildMap(vendors, "vendorID");

  dispatch({
    type: actionTypes.TRANSACTION_FETCHED,
    payload: {
      transactions,
      accounts,
      accountMap,
      categories,
      categoryMap,
      vendors,
      vendorMap,
      categoryGroups,
      categoryGroupMap,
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
