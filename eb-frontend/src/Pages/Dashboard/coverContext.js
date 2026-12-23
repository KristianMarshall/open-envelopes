import { createContext } from "react";

/**
 * Moves money into an overspent envelope: `(row) => void`, or null while the
 * Dashboard shows another month (a move is dated today, so it wouldn't change
 * that one). A context, since a list view card is rendered from a column that
 * has to stay the same object.
 */
export const CoverContext = createContext(null);
