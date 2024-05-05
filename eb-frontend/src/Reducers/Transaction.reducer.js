import { actionTypes } from "../Actions/Transaction.actions";

export default function transactionReducer(state, action) {
  switch (action.type) {
    case actionTypes.TRANSACTION_FETCHING:
      return {
        ...state,
        fetching: true,
      };
    case actionTypes.TRANSACTION_FETCHED:
      return {
        ...state,
        ...action.payload,
        fetching: false,
      };
    case actionTypes.TRANSACTION_CREATED:
      return {
        ...state,
        transactions: [
          {
            ...action.payload,
          },
          ...state.transactions,
        ],
      };
    case actionTypes.TRANSACTION_UPDATED:
      return {
        ...state,
        transactions: state.transactions.map((transaction) => {
          if (transaction.transactionID === action.payload.transactionID) {
            return {
              ...transaction,
              ...action.payload,
            };
          }
          return transaction;
        }),
      };
    case actionTypes.TRANSACTION_DELETED:
      return {
        ...state,
        transactions: state.transactions.filter(
          (transaction) =>
            transaction.transactionID !== action.payload.transactionID
        ),
      };
    default:
      return state;
  }
}
