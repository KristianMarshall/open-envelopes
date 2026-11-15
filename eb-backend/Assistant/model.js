// Which language model the assistant uses, from the environment:
//   ASSISTANT_PROVIDER  "anthropic", "openai-compatible" or "mock" (the e2e
//                       tests); unset or anything else = the assistant is off
//   ASSISTANT_MODEL     anthropic: the model, default claude-sonnet-5-5;
//                       openai-compatible: required (e.g. gpt-4o, llama3.1)
//   ANTHROPIC_API_KEY   anthropic: read by @ai-sdk/anthropic; without it the assistant is off
//   ASSISTANT_API_KEY   openai-compatible: optional (Ollama needs none)
//   ASSISTANT_BASE_URL  openai-compatible: required, e.g. https://api.openai.com/v1
//                       or an Ollama server's http://host:11434/v1
// `isEnabled()` tells the route whether the assistant exists at all;
// `getModelSettings()` returns the streamText options that depend on the
// provider (model and providerOptions).
const DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-5-5";

/** The model's name for the given environment (null while the assistant is off) */
const modelName = (env = process.env) => {
  switch (env.ASSISTANT_PROVIDER) {
    case "anthropic":
      return env.ANTHROPIC_API_KEY
        ? env.ASSISTANT_MODEL || DEFAULT_ANTHROPIC_MODEL
        : null;
    case "openai-compatible":
      return env.ASSISTANT_BASE_URL && env.ASSISTANT_MODEL
        ? env.ASSISTANT_MODEL
        : null;
    case "mock":
      return DEFAULT_ANTHROPIC_MODEL;
    default:
      return null;
  }
};

const isEnabled = (env = process.env) => modelName(env) !== null;

const getModelSettings = () => {
  const { ASSISTANT_PROVIDER, ASSISTANT_BASE_URL, ASSISTANT_API_KEY } =
    process.env;
  const name = modelName();
  if (ASSISTANT_PROVIDER === "mock") {
    return { model: require("./mockModel").createMockModel() };
  }
  if (ASSISTANT_PROVIDER === "openai-compatible") {
    const { createOpenAICompatible } = require("@ai-sdk/openai-compatible");
    const provider = createOpenAICompatible({
      name: "assistant",
      baseURL: ASSISTANT_BASE_URL,
      apiKey: ASSISTANT_API_KEY || undefined,
    });
    return { model: provider.chatModel(name) };
  }
  const { anthropic } = require("@ai-sdk/anthropic");
  return {
    model: anthropic(name),
    providerOptions: {
      anthropic: {
        thinking: { type: "adaptive" },
        // Caches the prompt prefix (tools, system prompt, earlier turns)
        cacheControl: { type: "ephemeral" },
      },
    },
  };
};

module.exports = { isEnabled, getModelSettings, modelName };
