// The approval IDs of the changes in the newest reply that still wait for the
// user's Approve or Deny (AI SDK tool parts in state "approval-requested").
// ApproveAllBar answers them all at once.

export function waitingApprovals(messages) {
  const last = messages.at(-1);
  if (last?.role !== "assistant") return [];
  return last.parts
    .filter((part) => part.state === "approval-requested" && part.approval?.id)
    .map((part) => part.approval.id);
}
