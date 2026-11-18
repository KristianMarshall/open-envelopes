// The assistant's guide: a markdown procedure the model loads when it needs it
// (read_setup_guide), so it costs no tokens in other chats. The text is read
// once here and also served as the MCP prompt `first-time-setup` (mcp.js).
const fs = require("node:fs");
const path = require("node:path");
const { z } = require("./schemas");

const setupGuide = fs.readFileSync(
  path.join(__dirname, "../guides/first-time-setup.md"),
  "utf8",
);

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
];

module.exports = { tools, setupGuide };
