// The Community grid has no undo/redo history: nothing is recorded and the
// toolbar controls render nothing. Same API as premium/gridHistory.js.
const history = {
  historyEventHandlers: undefined,
  recordSave: () => {},
  recordDelete: () => {},
};
const historyState = { enabled: false, canUndo: false, canRedo: false };

// eslint-disable-next-line @eslint-react/no-unnecessary-use-prefix -- same name as the Premium hook
export const useGridRowHistory = () => history;
// eslint-disable-next-line @eslint-react/no-unnecessary-use-prefix -- same name as the Premium hook
export const useGridHistoryState = () => historyState;
