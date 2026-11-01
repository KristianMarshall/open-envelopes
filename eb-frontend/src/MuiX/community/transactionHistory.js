export function createTransactionHistoryHandlers() {
	return {
		historyEventHandlers: undefined,
		recordDelete: (...args) => args[1](),
	};
}