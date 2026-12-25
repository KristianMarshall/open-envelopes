import { createContext } from "react";

/**
 * What a list view card's buttons do, each `(row) => void`: `clearPending`
 * marks a pending transaction as cleared, `acceptSuggestion` adds a suggested
 * one and `refuseSuggestion` leaves it out. A context, since a card is rendered
 * from a column that has to stay the same object.
 */
export const RowActionsContext = createContext(null);
