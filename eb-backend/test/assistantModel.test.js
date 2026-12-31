const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const {
  envModel,
  publicModel,
  chooseModel,
  modelSettings,
  isAzureOpenAIBaseURL,
} = require("../Assistant/model");
const { encryptKey } = require("../Assistant/secrets");

test("the environment has no model unless its provider is configured", () => {
  assert.equal(envModel({}), null);
  assert.equal(envModel({ ASSISTANT_PROVIDER: "other" }), null);
  assert.equal(envModel({ ASSISTANT_PROVIDER: "anthropic" }), null);
  assert.equal(envModel({ ASSISTANT_PROVIDER: "openai-compatible", ASSISTANT_MODEL: "m" }), null);
  assert.equal(envModel({ ASSISTANT_PROVIDER: "openai-compatible", ASSISTANT_BASE_URL: "http://x/v1" }), null);
});

test("anthropic needs a key and defaults the model", () => {
  const env = { ASSISTANT_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "k" };
  assert.equal(envModel(env).name, "claude-sonnet-5-5");
  assert.equal(envModel({ ...env, ASSISTANT_MODEL: "claude-x" }).name, "claude-x");
  assert.equal(envModel(env).provider, "From server settings");
  assert.equal(envModel(env).vision, true);
});

test("openai-compatible needs a base URL and a model, but no key", () => {
  const model = envModel({
    ASSISTANT_PROVIDER: "openai-compatible",
    ASSISTANT_BASE_URL: "http://localhost:11434/v1",
    ASSISTANT_MODEL: "llama3.1",
  });
  assert.equal(model.name, "llama3.1");
  assert.equal(model.id, "env");
});

test("Azure OpenAI uses the Responses API while other compatible endpoints remain on Chat Completions", () => {
  assert.equal(isAzureOpenAIBaseURL("https://resource.openai.azure.com/openai/v1"), true);
  assert.equal(isAzureOpenAIBaseURL("https://resource.services.ai.azure.com/openai/v1"), true);
  assert.equal(isAzureOpenAIBaseURL("https://api.openai.com/v1"), false);
  const azure = modelSettings({
    kind: "openai-compatible",
    name: "gpt-6-luna",
    baseURL: "https://resource.services.ai.azure.com/openai/v1",
    apiKey: "test-key",
    reasoningEffort: "low",
  });
  assert.equal(azure.model.provider, "openai.responses");
  assert.equal(azure.model.modelId, "gpt-6-luna");
  assert.deepEqual(azure.providerOptions, { openai: { reasoningEffort: "low" } });
  const azureDefault = modelSettings({
    kind: "openai-compatible",
    name: "gpt-6-luna",
    baseURL: "https://resource.services.ai.azure.com/openai/v1",
  });
  assert.equal(azureDefault.providerOptions, undefined);
  const compatible = modelSettings({ kind: "openai-compatible", name: "llama", baseURL: "http://localhost:11434/v1" });
  assert.equal(compatible.model.provider, "assistant.chat");
  const compatibleWithEffort = modelSettings({
    kind: "openai-compatible",
    name: "reasoning-model",
    baseURL: "http://localhost:11434/v1",
    reasoningEffort: "high",
  });
  assert.deepEqual(compatibleWithEffort.providerOptions, { assistant: { reasoningEffort: "high" } });
});

const entries = [
  { id: "env", label: "A", provider: "P", prices: null, vision: true },
  { id: "3", label: "B", provider: "Q", prices: { input: 1, output: 2, cached: null }, vision: false },
];

test("a request gets the model it names, else the first one", () => {
  assert.equal(chooseModel(entries, "3").label, "B");
  assert.equal(chooseModel(entries, "99").label, "A");
  assert.equal(chooseModel(entries, undefined).label, "A");
  assert.equal(chooseModel(entries, { id: "3" }).label, "A");
  assert.equal(chooseModel([], "3"), undefined);
});

test("the browser's view of a model holds no connection data", () => {
  const model = { ...entries[1], key: { cipher: "c" }, apiKey: "k", baseURL: "u", name: "n", kind: "anthropic" };
  assert.deepEqual(Object.keys(publicModel(model)).sort(), ["id", "label", "prices", "provider", "service", "vision"]);
  assert.equal(publicModel(model).vision, false);
});

test("the browser learns who gets the questions: the company, else the server's name", () => {
  const service = (kind, baseURL) => publicModel({ ...entries[1], kind, baseURL }).service;
  assert.equal(service("anthropic"), "Anthropic");
  assert.equal(service("openai-compatible", "https://smith.openai.azure.com/openai/v1"), "Microsoft Azure");
  assert.equal(service("openai-compatible", "https://api.openai.com/v1"), "OpenAI");
  assert.equal(service("openai-compatible", "http://ollama.local:11434/v1"), "ollama.local");
  assert.equal(service("openai-compatible", "ollama:11434/v1"), "ollama:11434/v1");
});

test("each kind of provider builds its own model; only Anthropic gets its options", () => {
  const compatible = modelSettings({ kind: "openai-compatible", name: "dep", baseURL: "http://x/v1" }, {});
  assert.equal(compatible.model.modelId, "dep");
  assert.equal(compatible.providerOptions, undefined);
  const anthropic = modelSettings({ kind: "anthropic", name: "claude-x", apiKey: "k" }, {});
  assert.equal(anthropic.model.modelId, "claude-x");
  assert.equal(anthropic.providerOptions.anthropic.thinking.type, "adaptive");
});

test("a stored key is decrypted when the model is built", () => {
  const env = { ASSISTANT_SECRET_KEY: crypto.randomBytes(32).toString("base64") };
  const key = encryptKey("sk-test", env);
  assert.equal(modelSettings({ kind: "anthropic", name: "m", key }, env).model.modelId, "m");
  assert.throws(() => modelSettings({ kind: "anthropic", name: "m", key }, {}), /ASSISTANT_SECRET_KEY/);
});

test("the mock provider answers for every model", () => {
  const settings = modelSettings({ kind: "openai-compatible", name: "other", baseURL: "http://x/v1" }, { ASSISTANT_PROVIDER: "mock" });
  assert.equal(settings.providerOptions, undefined);
  assert.equal(settings.model.provider, "mock-provider");
});
