// Which language models the assistant can use. They come from two places:
//  - the environment, one model (shown in the app as "From server settings"):
//      ASSISTANT_PROVIDER  "anthropic", "openai-compatible" or "mock" (the e2e
//                          tests); unset or anything else = none
//      ASSISTANT_MODEL     anthropic: the model, default claude-sonnet-5-5;
//                          openai-compatible: required (e.g. gpt-4o, llama3.1)
//      ANTHROPIC_API_KEY   anthropic: required
//      ASSISTANT_API_KEY   openai-compatible: optional (Ollama needs none)
//      ASSISTANT_BASE_URL  openai-compatible: required, e.g. https://api.openai.com/v1
//                          or an Ollama server's http://host:11434/v1
//  - the database: the providers and models saved in Settings (keys encrypted,
//    see secrets.js).
// A model entry is { id, label, provider, kind, name, baseURL, apiKey | key,
// prices }: id "env" for the environment's, else the database modelID as text.
// `loadModels()` lists them (the environment's first, so it is the default),
// `chooseModel()` picks the one a chat request names, else the default, and
// `modelSettings()` gives the streamText options for it, which on a hosted
// household also count what the environment's model uses. With
// ASSISTANT_PROVIDER=mock every entry answers from the scripted model.
const { assistantProviderTable, assistantUsageTable } = require("../db/queries");
const { decryptKey } = require("./secrets");

const DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-5-5";
const ENV_ID = "env";
const ENV_PROVIDER = "From server settings";

const isAzureOpenAIBaseURL = (baseURL) => {
  try {
    const { hostname } = new URL(baseURL);
    return (
      hostname === "openai.azure.com" ||
      hostname.endsWith(".openai.azure.com") ||
      hostname === "services.ai.azure.com" ||
      hostname.endsWith(".services.ai.azure.com")
    );
  } catch {
    return false;
  }
};

/** The environment's model as an entry, or null while it isn't configured */
const envModel = (env = process.env) => {
  const entry = (kind, name, rest) => ({
    id: ENV_ID,
    label: name,
    provider: ENV_PROVIDER,
    kind,
    name,
    prices: null,
    vision: true,
    ...rest,
  });
  switch (env.ASSISTANT_PROVIDER) {
    case "anthropic":
      return env.ANTHROPIC_API_KEY
        ? entry("anthropic", env.ASSISTANT_MODEL || DEFAULT_ANTHROPIC_MODEL, {
            apiKey: env.ANTHROPIC_API_KEY,
          })
        : null;
    case "openai-compatible":
      return env.ASSISTANT_BASE_URL && env.ASSISTANT_MODEL
        ? entry("openai-compatible", env.ASSISTANT_MODEL, {
            baseURL: env.ASSISTANT_BASE_URL,
            apiKey: env.ASSISTANT_API_KEY || undefined,
          })
        : null;
    case "mock":
      return entry("anthropic", DEFAULT_ANTHROPIC_MODEL, {});
    default:
      return null;
  }
};

const priceOrNull = (value) => (value === null ? null : Number(value));

/** A database row (see getModelRows) as an entry; the key stays encrypted */
const rowToModel = (row) => ({
  id: String(row.modelID),
  label: row.modelLabel,
  provider: row.providerName,
  kind: row.providerKind,
  name: row.modelName,
  baseURL: row.providerBaseURL ?? undefined,
  reasoningEffort: row.modelReasoningEffort ?? undefined,
  vision: Boolean(row.modelVision),
  key: row.providerKeyCipher
    ? {
        cipher: row.providerKeyCipher,
        iv: row.providerKeyIV,
        tag: row.providerKeyTag,
      }
    : null,
  prices:
    row.modelPriceInput === null &&
    row.modelPriceOutput === null &&
    row.modelPriceCached === null
      ? null
      : {
          input: priceOrNull(row.modelPriceInput),
          output: priceOrNull(row.modelPriceOutput),
          cached: priceOrNull(row.modelPriceCached),
        },
});

/** Every model the assistant can use, the environment's first */
async function loadModels(env = process.env) {
  const rows = await assistantProviderTable.getModelRows();
  return [envModel(env), ...rows.map(rowToModel)].filter(Boolean);
}

/**
 * Who gets the questions asked of a model, as the chat's notice names it: the
 * company, or the server's name for any other address (one's own Ollama)
 */
const serviceName = ({ kind, baseURL }) => {
  if (kind === "anthropic") return "Anthropic";
  if (isAzureOpenAIBaseURL(baseURL)) return "Microsoft Azure";
  // The server settings' address isn't checked, so it may not be a full one
  const hostname = (URL.canParse(baseURL) && new URL(baseURL).hostname) || String(baseURL);
  return hostname === "api.openai.com" ? "OpenAI" : hostname;
};

/** What the browser needs to know about a model (never a key) */
const publicModel = (model) => ({
  id: model.id,
  label: model.label,
  provider: model.provider,
  service: serviceName(model),
  prices: model.prices,
  vision: model.vision,
});

/** The model a request names, else the default (the first); undefined when there are none */
const chooseModel = (models, requestedID) =>
  models.find((model) => model.id === requestedID) ?? models[0];

/** The model and its provider's options for an entry */
function providerSettings(entry, env = process.env) {
  if (env.ASSISTANT_PROVIDER === "mock") {
    return { model: require("./mockModel").createMockModel() };
  }
  const apiKey = entry.key ? decryptKey(entry.key, env) : entry.apiKey;
  if (entry.kind === "openai-compatible") {
    if (isAzureOpenAIBaseURL(entry.baseURL)) {
      const { createOpenAI } = require("@ai-sdk/openai");
      const provider = createOpenAI({
        baseURL: entry.baseURL,
        apiKey: apiKey || undefined,
      });
      return {
        model: provider.responses(entry.name),
        ...(entry.reasoningEffort
          ? { providerOptions: { openai: { reasoningEffort: entry.reasoningEffort } } }
          : {}),
      };
    }
    const { createOpenAICompatible } = require("@ai-sdk/openai-compatible");
    const provider = createOpenAICompatible({
      name: "assistant",
      baseURL: entry.baseURL,
      apiKey: apiKey || undefined,
    });
    return {
      model: provider.chatModel(entry.name),
      ...(entry.reasoningEffort
        ? { providerOptions: { assistant: { reasoningEffort: entry.reasoningEffort } } }
        : {}),
    };
  }
  const { createAnthropic } = require("@ai-sdk/anthropic");
  const provider = createAnthropic({
    apiKey: apiKey || undefined,
    baseURL: entry.baseURL,
  });
  return {
    model: provider(entry.name),
    // Only Anthropic's models understand these options
    providerOptions: {
      anthropic: {
        thinking: { type: "adaptive" },
        // Caches the prompt prefix (tools, system prompt, earlier turns)
        cacheControl: { type: "ephemeral" },
      },
    },
  };
}

/**
 * The streamText (or generateText) options for an entry. Every call made with
 * them on the environment's key is counted where USAGE_ANALYTICS is set, since
 * whoever runs the households pays for it (docs/code/usage.md); a household's
 * own provider never is.
 */
function modelSettings(entry, env = process.env) {
  const settings = providerSettings(entry, env);
  if (entry.id !== ENV_ID || !env.USAGE_ANALYTICS) return settings;
  return {
    ...settings,
    // Not awaited, so the reply never waits for it or fails with it
    onStepEnd: (step) => {
      assistantUsageTable
        .addStep(entry.name, step)
        .catch((error) => console.error("Counting the assistant's usage failed:", error));
    },
  };
}

module.exports = {
  envModel,
  loadModels,
  publicModel,
  chooseModel,
  modelSettings,
  isAzureOpenAIBaseURL,
};
