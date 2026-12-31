// The page the user is on, which the chat panel sends with every request
// (`page: { name, path, layout }`, eb-frontend/src/Assistant/pageContext.js):
// `name` is open_page's name for it (null for a page it can't open), `path`
// the address (pathname and search) and `layout` where the chat sits:
// "covers" (a full-screen dialog on a phone), "beside" (a drawer beside the
// page) or "beside-cards" (beside a page so narrow its tables are cards).
// The chat route checks it with `checkPage` and adds `pageLine(page)` to the
// newest user message as the model sees it (`withPageLine`), never to the
// system prompt (it would break the prompt cache) or the saved conversation.
// The prompt's rules for each layout are in systemPrompt.js.
const { z } = require("zod");
const ApiError = require("../utils/ApiError");

const LAYOUTS = ["covers", "beside", "beside-cards"];

// Each open_page name (tools/browser.js; a unit test keeps them the same) as
// the user sees it, and its section of the user guide (tools/guides.js)
const PAGES = {
  dashboard: { title: "the Dashboard", section: "Dashboard" },
  transactions: { title: "Transactions", section: "Transactions" },
  calendar: { title: "the bill Calendar", section: "Calendar" },
  envelope_transfer: { title: "Envelope Transfer", section: "Envelope Transfer" },
  net_worth: { title: "Net Worth", section: "Net Worth" },
  portfolio: { title: "the Portfolio's holdings", section: "Portfolio" },
  portfolio_activity: { title: "the Portfolio's Activity tab", section: "Portfolio" },
  spending: { title: "Spending", section: "Spending" },
  account_reports: { title: "Account Reports", section: "Account Reports" },
  settings: { title: "Settings", section: "Settings" },
};

// Settings' sections by the last part of the address (/settings itself is
// their list); some have their own section of the guide. One per section of
// eb-frontend/src/Pages/Settings/sections.jsx (test/assistantPage.test.js
// checks)
const SETTINGS_SECTIONS = {
  budget: { title: "Budget Config", section: "Budget Config" },
  accounts: { title: "Accounts" },
  vendors: { title: "Vendors" },
  "net-worth": { title: "Net Worth", section: "Net Worth" },
  users: { title: "Users and passkeys", section: "Users and passkeys" },
  "connected-apps": { title: "Connected apps" },
  assistant: { title: "Assistant", section: "The budget assistant" },
  display: { title: "Display and updates" },
  backups: { title: "Backups", section: "Backups" },
};

const pageSchema = z.strictObject({
  name: z.enum(Object.keys(PAGES)).nullable(),
  path: z.string().startsWith("/").max(500),
  layout: z.enum(LAYOUTS),
});

/**
 * @param {unknown} page - the request's `page`
 * @returns {{ name, path, layout } | undefined} undefined when there is none
 *   (a tab opened before the panel sent it)
 * @throws {ApiError} 400 for anything else
 */
const checkPage = (page) => {
  if (page === undefined) return undefined;
  const result = pageSchema.safeParse(page);
  if (!result.success) throw new ApiError(400, "Invalid page.");
  return result.data;
};

// The page's title and guide section, with Settings' section
const pageInfo = ({ name, path }) => {
  const info = PAGES[name];
  if (name !== "settings") return info;
  const settings = SETTINGS_SECTIONS[new URL(path, "http://app").pathname.split("/")[2]];
  if (!settings) return info;
  return { title: `Settings > ${settings.title}`, section: settings.section ?? info.section };
};

// What the address's query says, in words
const addressDetails = (path) => {
  const query = new URL(path, "http://app").searchParams;
  return [
    query.get("endDate") && `month ${query.get("endDate")}`,
    query.get("account") && `investment account ${query.get("account")} (portfolioAccountID)`,
    query.get("holding") &&
      `the holding of security ${query.get("holding")} (securityID; get_holding has its figures)`,
    query.get("date") && `as of ${query.get("date")}`,
  ].filter(Boolean);
};

const LAYOUT_TEXT = {
  covers: "The chat covers the whole screen (a phone): the page is hidden behind it.",
  beside: "The chat sits beside the page; both are in view.",
  "beside-cards":
    "The chat sits beside the page, which is so narrow that its tables show as cards (list view).",
};

/** Starts the page line, so it can be told apart from what the user typed. */
const PAGE_LINE_PREFIX = "[The user's screen]";

/** The page in words, for the model. */
const pageLine = (page) => {
  const details = addressDetails(page.path);
  const address = `address ${page.path}${details.length ? `: ${details.join(", ")}` : ""}`;
  if (!page.name)
    return `${PAGE_LINE_PREFIX} They're on a page open_page can't open (${address}). ${LAYOUT_TEXT[page.layout]}`;
  const { title, section } = pageInfo(page);
  return [
    `${PAGE_LINE_PREFIX} They're on ${title} (open_page name "${page.name}"; ${address}).`,
    LAYOUT_TEXT[page.layout],
    `The user guide's section for it is "${section}" (read_user_guide).`,
  ].join(" ");
};

/**
 * The messages with the page line added to the newest user message.
 * @param {Array} messages - UI messages, as they go to the model
 * @param {object | undefined} page - from checkPage
 */
const withPageLine = (messages, page) => {
  if (!page) return messages;
  const newest = messages.findLastIndex((message) => message.role === "user");
  if (newest < 0) return messages;
  return messages.map((message, index) =>
    index === newest
      ? { ...message, parts: [...message.parts, { type: "text", text: pageLine(page) }] }
      : message,
  );
};

module.exports = { PAGES, PAGE_LINE_PREFIX, SETTINGS_SECTIONS, checkPage, pageLine, withPageLine };
