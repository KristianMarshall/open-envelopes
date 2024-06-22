import { useEffect, useReducer, useRef } from "react";
import StateContext from "../Context/StateContext";
import mainReducer from "../Reducers/MainReducer";

export const StateProvider = ({ children, initialState }) => {
  const [state, dispatch] = useReducer(mainReducer, initialState);
  const stateRef = useRef(state);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const undo = (e) => {
      if (e.ctrlKey && e.key === "z") console.log("Undo");
    };
    window.addEventListener("keydown", undo);
    return () => window.removeEventListener("keydown", undo);
  }, []);

  return (
    <StateContext.Provider value={{ ...state, dispatch }}>
      {children}
    </StateContext.Provider>
  );
};
