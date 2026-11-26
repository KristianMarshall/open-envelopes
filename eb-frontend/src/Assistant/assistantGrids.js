// How the assistant reaches the open page's grid. A page's main grid calls
// `useAssistantGrid(name, apiRef)` and spreads the result on the grid: while
// the page is mounted the grid is registered under its name, so the chat
// panel's set_grid_view and read_screen tools can find it. The result is `aiAssistant` and
// `onPrompt`, Data Grid Premium's AI Assistant hooks: the tool hands the grid a
// ready-made PromptResponse through `onPrompt` and `processPrompt()` applies
// it (filters, sorting, grouping, aggregation, pivoting), so we reuse the
// grid's own apply code. The default toolbar would show an assistant button
// for `aiAssistant`, but our grids use their own toolbars, so nothing appears.
import { useEffect } from "react";

const grids = new Map(); // name -> apiRef of the mounted grid

// The response waiting for the grid's processPrompt() to ask for it
let pendingResponse;
const gridProps = {
  aiAssistant: true,
  onPrompt: async () => pendingResponse,
};

/** Registers the grid while its page is open; spread the result on the grid. */
export const useAssistantGrid = (name, apiRef) => {
  useEffect(() => {
    grids.set(name, apiRef);
    return () => {
      if (grids.get(name) === apiRef) grids.delete(name);
    };
  }, [name, apiRef]);
  return gridProps;
};

/** The open page's grid as { name, apiRef } (the newest registered), else null. */
export const openGrid = () => {
  const open = [...grids].filter(([, apiRef]) => apiRef.current?.aiAssistant).at(-1);
  return open ? { name: open[0], apiRef: open[1] } : null;
};

/** The named grid's apiRef once it is open (a page just opened needs a moment), else null. */
export const waitForGrid = async (name, timeoutMs = 5000) => {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const apiRef = grids.get(name);
    if (apiRef?.current?.aiAssistant) return apiRef;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return null;
};

/** Applies a PromptResponse to the grid; rejects when the grid refuses it. */
export const applyGridResponse = async (apiRef, response) => {
  pendingResponse = response;
  try {
    const result = await apiRef.current.aiAssistant.processPrompt("Set the view");
    if (result instanceof Error) throw result;
  } finally {
    pendingResponse = undefined;
  }
};
