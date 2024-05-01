import { useContext } from "react";
import StateContext from "../Context/StateContext";

//Lazy function so I don't have to do two imports every time i need state
export default function useProvidedState() {
  return useContext(StateContext);
}
