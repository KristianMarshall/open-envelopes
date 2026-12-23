import { createContext } from "react";

/**
 * Marks a pending transaction as cleared: `(row) => void`. A context, since a
 * list view card is rendered from a column that has to stay the same object.
 */
export const ClearPendingContext = createContext(null);
