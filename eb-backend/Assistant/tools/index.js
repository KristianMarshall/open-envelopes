// The assistant's tool registry: every tool, in one array. A tool is plain
// data, { name, description, input (zod), readOnly, run(args, ctx) }, where
// ctx is { sourceID, today } (the SSE source ID of the change, see
// Routes/Assistant.route.js, and the user's local date as yyyy-MM-dd). A tool
// that isn't readOnly asks for approval, and has a `summary` argument the
// caller strips before run(); `destructive: true` marks deletes. `approval:
// false` (the memory notes only) is a change that runs without asking: it
// touches no budget data, and has no summary. ctx also has userID and, in the
// chat, conversationID. A tool with `browser: true` has no run(): the chat
// panel does it on the open page. MCP leaves it out, and one with `chatOnly:
// true`, which needs what a browser tool returned. `mcpScope` (refresh_portfolio_prices only)
// is the OAuth scope MCP asks of it instead of the one readOnly implies; MCP
// sets ctx.readOnly for a token without budget:write.
// See docs/features/assistant/plan.md.
module.exports = [
  ...require("./accounts"),
  ...require("./envelopes"),
  ...require("./vendors"),
  ...require("./transactions"),
  ...require("./suggestions"),
  ...require("./envelopeTransfers"),
  ...require("./netWorth"),
  ...require("./portfolio"),
  ...require("./portfolioChanges"),
  ...require("./reports"),
  ...require("./memory"),
  ...require("./guides").tools,
  ...require("./browser"),
];
