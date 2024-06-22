import { actionTypes } from "../Actions/Category.actions";
import { buildMap } from "../utils/common";

export default function categoryReducer(state, action) {
  switch (action.type) {
    case actionTypes.CATEGORY_FETCHING:
      return {
        ...state,
        fetching: true,
      };
    case actionTypes.CATEGORY_FETCHED:
      return {
        ...state,
        ...action.payload,
        categoryMap: buildMap(action.payload.categories, "categoryID"),
        categoryGroupMap: buildMap(action.payload.categoryGroups, "catGroupID"),
        fetching: false,
      };
    case actionTypes.CATEGORY_CREATED:
      return {
        ...state,
        categories: [
          {
            ...action.payload,
          },
          ...state.categories,
        ],
      };
    case actionTypes.CATEGORY_UPDATED:
      return {
        ...state,
        categories: state.categories.map((category) => {
          if (category.categoryID === action.payload.update.categoryID) {
            return {
              ...category,
              ...action.payload.update,
            };
          }
          return category;
        }),
      };
    case actionTypes.CATEGORY_DELETED:
      return {
        ...state,
        categories: state.categories.filter(
          (category) => category.categoryID !== action.payload.categoryID
        ),
      };
    default:
      return state;
  }
}
