// What the assistant used on the server settings' key (docs/code/usage.md):
// totals per month and model for the household, never who asked or what. Written
// with querySql, so no SSE events. The households' admin page reads the table
// itself (readUsage in scripts/households.mjs) and works out the cost.
const { querySql } = require("../db");

/**
 * How many searches one web search result was: OpenAI's says what the call did,
 * which can be several searches, or only opening a page it had found
 */
const searchesOf = ({ output }) => {
  if (!output?.action) return 1;
  return output.action.type === "search" ? output.action.queries?.length || 1 : 0;
};

/** Adds one finished model call: `step` is what the AI SDK gives onStepEnd */
async function addStep(model, { usage, toolResults }) {
  const searches = toolResults
    .filter((result) => result.toolName === "web_search")
    .reduce((sum, result) => sum + searchesOf(result), 0);
  await querySql(
    `INSERT INTO assistantUsage (usageMonth, model, input, cachedInput, cacheWrite, output, searches)
     VALUES (DATE_FORMAT(UTC_DATE(), '%Y-%m-01'), ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE input = input + VALUES(input), cachedInput = cachedInput + VALUES(cachedInput),
       cacheWrite = cacheWrite + VALUES(cacheWrite), output = output + VALUES(output),
       searches = searches + VALUES(searches);`,
    [
      model,
      usage.inputTokens ?? 0,
      usage.inputTokenDetails?.cacheReadTokens ?? 0,
      usage.inputTokenDetails?.cacheWriteTokens ?? 0,
      usage.outputTokens ?? 0,
      searches,
    ],
  );
}

module.exports = { addStep };
