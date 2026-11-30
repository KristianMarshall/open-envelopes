// Web search for the budget assistant (docs/features/assistant-web-search.md):
// the model provider's own search, which runs on the provider's side (our
// server never fetches a page). The chat route adds `webSearchTool(model)` to
// the tools as `web_search` while the household's switch is on
// (appSettings.assistantWebSearch); a model without one (Ollama and other
// OpenAI-compatible servers) doesn't get it, and the system prompt tells it to
// say it can't search. Not in the tool registry, so it never waits for
// Approve and isn't offered over MCP.
const { isAzureOpenAIBaseURL } = require("./model");

const WEB_SEARCH = "web_search";
// Per model request; a reply runs a few at most
const MAX_SEARCHES = 5;

/** The provider's web search tool for a model entry, or undefined when it has none */
function webSearchTool(entry) {
  if (entry.kind === "anthropic") {
    // The first version: every current Claude model accepts it (the newer
    // ones add filtering through code execution, which not every model has)
    const { anthropic } = require("@ai-sdk/anthropic");
    return anthropic.tools.webSearch_20250305({ maxUses: MAX_SEARCHES });
  }
  if (entry.kind === "openai-compatible" && isAzureOpenAIBaseURL(entry.baseURL)) {
    // Azure models go through the Responses API (model.js), which has it
    const { openai } = require("@ai-sdk/openai");
    return openai.tools.webSearch({});
  }
  return undefined;
}

// A search's result as the panel needs it: Anthropic's results carry the
// page's text encrypted (several KB each), which only the provider can read
// and which would go back and forth in every later chat request and the
// saved conversation. The model doesn't need it later either: past searches
// are left out of its history (modelHistory.js).
const slimResult = (output) =>
  Array.isArray(output)
    ? output.map(({ url, title, pageAge }) => ({ url, title, pageAge }))
    : output;

/**
 * A transform of streamText's stream (before toUIMessageStream, so the panel
 * and the saved conversation both get it) that slims each web search's
 * result. The steps of the same reply still send the provider its full
 * results: the AI SDK keeps those itself.
 */
const slimSearchResults = () =>
  new TransformStream({
    transform(part, controller) {
      controller.enqueue(
        part.type === "tool-result" && part.toolName === WEB_SEARCH
          ? { ...part, output: slimResult(part.output) }
          : part,
      );
    },
  });

module.exports = { WEB_SEARCH, webSearchTool, slimResult, slimSearchResults };
