import { useReducer } from "react";
import StateContext from "../Context/StateContext";
import mainReducer from "../Reducers/MainReducer";

export const StateProvider = ({ children, initialState }) => {
  const [state, dispatch] = useReducer(mainReducer, initialState);

  return (
    <StateContext.Provider value={{ ...state, dispatch }}>
      {children}
    </StateContext.Provider>
  );
};
