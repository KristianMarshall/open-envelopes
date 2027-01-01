const transactionTable = require("./Transaction.queries.js");
const transactionImport = require("./TransactionImport.queries.js");
const categoryTable = require("./Category.queries.js");
const accountTable = require("./Account.queries.js");
const vendorTable = require("./Vendor.queries.js");
const catTransferTable = require("./CategoryTransfer.queries.js");
const netWorthTable = require("./NetWorth.queries.js");
const netWorthCategoryTable = require("./NetWorthCategory.queries.js");
const loanTable = require("./Loan.queries.js");
const portfolioFunding = require("./PortfolioFunding.queries.js");
const dashboard = require("./Dashboard.queries.js");
const reports = require("./Reports.queries.js");
const settings = require("./Settings.queries.js");
const assistantProviderTable = require("./AssistantProvider.queries.js");
const assistantConversationTable = require("./AssistantConversation.queries.js");
const assistantMemoryTable = require("./AssistantMemory.queries.js");
const assistantAttachmentTable = require("./AssistantAttachment.queries.js");
const userTable = require("./User.queries.js");
const passkeyTable = require("./Passkey.queries.js");
const passkeyLinkTable = require("./PasskeyLink.queries.js");
const setupProgress = require("./SetupProgress.queries.js");
const backupDeviceTable = require("./BackupDevice.queries.js");
const suggestions = require("./Suggestion.queries.js");
const pageVisitTable = require("./PageVisit.queries.js");
const assistantUsageTable = require("./AssistantUsage.queries.js");
const appErrorTable = require("./AppError.queries.js");
const limitHitTable = require("./LimitHit.queries.js");

module.exports = {
  transactionTable,
  transactionImport,
  catTransferTable,
  categoryTable,
  accountTable,
  vendorTable,
  netWorthTable,
  netWorthCategoryTable,
  loanTable,
  userTable,
  passkeyTable,
  passkeyLinkTable,
  assistantProviderTable,
  assistantConversationTable,
  assistantMemoryTable,
  assistantAttachmentTable,
  portfolioFunding,
  dashboard,
  reports,
  settings,
  setupProgress,
  backupDeviceTable,
  suggestions,
  pageVisitTable,
  assistantUsageTable,
  appErrorTable,
  limitHitTable,
};
