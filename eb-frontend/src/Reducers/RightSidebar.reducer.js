import { actionTypes } from "../Actions/RightSidebar.actions";
import { actionTypes as transactionActionTypes } from "../Actions/Transaction.actions";
import { actionTypes as catTranActionTypes } from "../Actions/CatTransfer.actions";

export default function rightSidebarReducer(state, action) {
  switch (action.type) {
    case actionTypes.SET_RIGHT_SIDEBAR_OPEN:
      return {
        ...state,
        open: action.payload === undefined ? !state.open : action.payload,
      };
    case actionTypes.RIGHT_SIDEBAR_FETCHING:
      return {
        ...state,
        fetching: action.payload,
      };
    case actionTypes.RIGHT_SIDEBAR_FETCHED:
      return {
        ...state,
        ...action.payload,
        fetching: false,
      };
    case transactionActionTypes.TRANSACTION_CREATED:
      return {
        ...state,
        accounts: state.accounts.map((account) => {
          if (account.accountID === action.payload.accountID) {
            return {
              ...account,
              balance: account.balance + action.payload.transactionAmt,
            };
          }
          return account;
        }),
        categoryBalances: state.categoryBalances.map((categoryBalance) => {
          if (categoryBalance.categoryID === action.payload.categoryID) {
            return {
              ...categoryBalance,
              Balance: categoryBalance.Balance + action.payload.transactionAmt,
            };
          }
          return categoryBalance;
        }),
      };
    case transactionActionTypes.TRANSACTION_UPDATED:
      return {
        ...state,
        accounts: state.accounts.map((account) => {
          // If the accountID is the same as the original accountID, then we need to update the balance
          if (
            action.payload.update.accountID ===
            action.payload.original.accountID
          ) {
            if (account.accountID === action.payload.update.accountID)
              return {
                ...account,
                balance:
                  account.balance +
                  action.payload.update.transactionAmt -
                  action.payload.original.transactionAmt,
              };
            // If the accountID is different, then we need to update both the original and the new account
          } else {
            if (account.accountID === action.payload.original.accountID) {
              return {
                ...account,
                balance:
                  account.balance - action.payload.original.transactionAmt,
              };
            } else if (account.accountID === action.payload.update.accountID) {
              return {
                ...account,
                balance: account.balance + action.payload.update.transactionAmt,
              };
            }
          }
          return account;
        }),
        categoryBalances: state.categoryBalances.map((categoryBalance) => {
          // If the categoryID is the same as the original categoryID, then we need to update the balance
          if (
            action.payload.original.categoryID ===
            action.payload.update.categoryID
          ) {
            if (
              categoryBalance.categoryID === action.payload.update.categoryID
            ) {
              return {
                ...categoryBalance,
                Balance:
                  categoryBalance.Balance +
                  action.payload.update.transactionAmt -
                  action.payload.original.transactionAmt,
              };
            }
            // If the categoryID is different, then we need to update both the original and the new category
          } else {
            if (
              categoryBalance.categoryID === action.payload.original.categoryID
            ) {
              return {
                ...categoryBalance,
                Balance:
                  categoryBalance.Balance -
                  action.payload.original.transactionAmt,
              };
            } else if (
              categoryBalance.categoryID === action.payload.update.categoryID
            ) {
              return {
                ...categoryBalance,
                Balance:
                  categoryBalance.Balance +
                  action.payload.update.transactionAmt,
              };
            }
          }
          return categoryBalance;
        }),
      };
    case transactionActionTypes.TRANSACTION_DELETED:
      return {
        ...state,
        accounts: state.accounts.map((account) => {
          if (account.accountID === action.payload.accountID) {
            return {
              ...account,
              balance: account.balance - action.payload.transactionAmt,
            };
          }
          return account;
        }),
        categoryBalances: state.categoryBalances.map((categoryBalance) => {
          if (categoryBalance.categoryID === action.payload.categoryID) {
            return {
              ...categoryBalance,
              Balance: categoryBalance.Balance - action.payload.transactionAmt,
            };
          }
          return categoryBalance;
        }),
      };
    case catTranActionTypes.CAT_TRANSFER_CREATED:
      return {
        ...state,
        categoryBalances: state.categoryBalances.map((categoryBalance) => {
          if (categoryBalance.categoryID === action.payload.fromCategoryID) {
            return {
              ...categoryBalance,
              Balance: categoryBalance.Balance - action.payload.catTranAmt,
            };
          } else if (
            categoryBalance.categoryID === action.payload.toCategoryID
          ) {
            return {
              ...categoryBalance,
              Balance: categoryBalance.Balance + action.payload.catTranAmt,
            };
          }
          return categoryBalance;
        }),
      };
    case catTranActionTypes.CAT_TRANSFER_DELETED:
      return {
        ...state,
        categoryBalances: state.categoryBalances.map((categoryBalance) => {
          if (categoryBalance.categoryID === action.payload.fromCategoryID) {
            return {
              ...categoryBalance,
              Balance: categoryBalance.Balance + action.payload.catTranAmt,
            };
          } else if (
            categoryBalance.categoryID === action.payload.toCategoryID
          ) {
            return {
              ...categoryBalance,
              Balance: categoryBalance.Balance - action.payload.catTranAmt,
            };
          }
          return categoryBalance;
        }),
      };
    case catTranActionTypes.CAT_TRANSFER_UPDATED:
      return {
        ...state,
        categoryBalances: state.categoryBalances.map((categoryBalance) => {
          if (categoryBalance.categoryID === action.payload.fromCategoryID) {
            return {
              ...categoryBalance,
              Balance:
                categoryBalance.Balance +
                action.payload.original.catTranAmt -
                action.payload.updated.catTranAmt,
            };
          } else if (
            categoryBalance.categoryID === action.payload.toCategoryID
          ) {
            return {
              ...categoryBalance,
              Balance:
                categoryBalance.Balance +
                action.payload.updated.catTranAmt -
                action.payload.original.catTranAmt,
            };
          }
          return categoryBalance;
        }),
      };
    default:
      return state;
  }
}
