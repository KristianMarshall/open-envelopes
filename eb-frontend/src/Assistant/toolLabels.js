// What the chat shows for a tool call instead of the tool's own name.
const LABELS = {
  list_accounts: "Looked up accounts",
  list_envelopes: "Looked up envelopes",
  budget_month: "Checked the monthly budget",
  list_vendors: "Looked up vendors",
  find_transactions: "Looked up transactions",
  spending_summary: "Summarised spending",
  list_envelope_transfers: "Looked up envelope transfers",
  got_paid_preview: "Previewed Got Paid",
  net_worth: "Checked net worth",
  account_reports: "Ran an account report",
};

/** A tool's readable name; a tool without a label shows its name with spaces. */
export const toolLabel = (toolName) =>
  LABELS[toolName] ?? toolName.replaceAll("_", " ");
