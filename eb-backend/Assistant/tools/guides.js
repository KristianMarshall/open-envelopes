// The assistant's guides, markdown files read once here:
// - first-time-setup.md, a procedure the model loads when it needs it
//   (read_setup_guide), so it costs no tokens in other chats; also the MCP
//   prompt `first-time-setup` (mcp.js).
// - user-guide.md, a copy of docs/user/guide.md (the backend's image is built
//   from eb-backend/ only; test/assistantGuides.test.js fails when the two
//   differ). read_user_guide returns it without its images; its "The idea"
//   section is part of the system prompt (guideSection), and the page line
//   names the section of the page the user is on (Assistant/pageContext.js).
const fs = require("node:fs");
const path = require("node:path");
const { z } = require("./schemas");

const readGuide = (name) =>
  fs.readFileSync(path.join(__dirname, "../guides", name), "utf8");

const setupGuide = readGuide("first-time-setup.md");
const userGuideFile = readGuide("user-guide.md");

// The guide's screenshots mean nothing to the model: a line that is only an
// image goes, and so do the blank lines it leaves twice over
const withoutImages = (markdown) =>
  markdown
    .split("\n")
    .filter((line) => !/^\s*!\[[^\]]*\]\([^)]*\)\s*$/.test(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");

const userGuide = withoutImages(userGuideFile);

/**
 * The text of one "## " section of the user guide, without its heading.
 * @throws {Error} when the guide has no such section (checked by the tests)
 */
const guideSection = (heading) => {
  const lines = userGuide.split("\n");
  const start = lines.indexOf(`## ${heading}`);
  if (start < 0) throw new Error(`The user guide has no section "${heading}".`);
  const end = lines.findIndex((line, index) => index > start && line.startsWith("## "));
  return lines
    .slice(start + 1, end < 0 ? undefined : end)
    .join("\n")
    .trim();
};

const tools = [
  {
    name: "read_setup_guide",
    description:
      "The step-by-step procedure for setting up a new budget from the " +
      "user's bank statements (accounts, transactions, envelopes, pay). " +
      "Call it first when the budget has no envelopes besides the built-in " +
      "Available to Budget and Account Transfer, or the user asks to set up or rebuild their budget, then " +
      "follow it.",
    input: z.object({}),
    readOnly: true,
    run: async () => ({ guide: setupGuide }),
  },
  {
    name: "read_user_guide",
    description:
      "The app's user guide: what each page does and how to use it (Dashboard, " +
      "Transactions, Envelope Transfer and Got Paid, Net Worth, Portfolio, Account " +
      "Reports, Settings, undo, users and passkeys, the assistant, phones). Read it " +
      "before answering how a feature of the app works or how to do something in it.",
    input: z.object({}),
    readOnly: true,
    run: async () => ({ guide: userGuide }),
  },
];

module.exports = { tools, setupGuide, userGuide, guideSection };
