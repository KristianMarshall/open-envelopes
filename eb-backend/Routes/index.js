const transactions = require("./Transactions.route.js");
const categoryTransfer = require("./CategoryTransfer.route.js");
const categories = require("./Categories.route.js");
const dashboard = require("./Dashboard.route.js");
const accounts = require("./Accounts.route.js");
const vendors = require("./Vendors.route.js");
const reports = require("./Reports.route.js");
const settings = require("./Settings.route.js");
const netWorth = require("./NetWorth.route.js");
const portfolio = require("./Portfolio.route.js");
const user = require("./User.route.js");
const passkeys = require("./Passkeys.route.js");
const users = require("./Users.route.js");
const devices = require("./Devices.route.js");
const assistant = require("./Assistant.route.js");
const assistantProviders = require("./AssistantProviders.route.js");
const assistantConversations = require("./AssistantConversations.route.js");
const assistantMemory = require("./AssistantMemory.route.js");
const assistantAttachments = require("./AssistantAttachments.route.js");
const updates = require("./Updates.route.js");
const backups = require("./Backups.route.js");
const setupProgress = require("./SetupProgress.route.js");
const feedback = require("./Feedback.route.js");
const suggestions = require("./Suggestions.route.js");
const usage = require("./Usage.route.js");
const { router: events } = require("./Events.route.js");

module.exports = {
  transactions,
  categoryTransfer,
  categories,
  dashboard,
  accounts,
  vendors,
  reports,
  settings,
  netWorth,
  portfolio,
  user,
  passkeys,
  users,
  devices,
  assistant,
  assistantProviders,
  assistantConversations,
  assistantMemory,
  assistantAttachments,
  updates,
  backups,
  setupProgress,
  feedback,
  suggestions,
  usage,
  events,
};
