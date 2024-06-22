import { actionTypes } from "../Actions/CatTransfer.actions";

export default function catTransferReducer(state, action) {
  switch (action.type) {
    case actionTypes.CAT_TRANSFER_FETCHING:
      return {
        ...state,
        fetching: true,
      };
    case actionTypes.CAT_TRANSFER_FETCHED:
      return {
        ...state,
        ...action.payload,
        fetching: false,
      };
    case actionTypes.CAT_TRANSFER_CREATED:
      return {
        ...state,
        catTransfer: [
          {
            ...action.payload,
          },
          ...state.catTransfer,
        ],
      };
    case actionTypes.CAT_TRANSFER_UPDATED:
      return {
        ...state,
        catTransfer: state.catTransfer.map((catTransfer) => {
          if (catTransfer.catTranID === action.payload.update.catTranID) {
            return {
              ...catTransfer,
              ...action.payload.update,
            };
          }
          return catTransfer;
        }),
      };
    case actionTypes.CAT_TRANSFER_DELETED:
      return {
        ...state,
        catTransfer: state.catTransfer.filter(
          (catTransfer) => catTransfer.catTranID !== action.payload.catTranID
        ),
      };
    default:
      return state;
  }
}
