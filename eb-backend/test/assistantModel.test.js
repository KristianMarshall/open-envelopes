const test = require("node:test");
const assert = require("node:assert/strict");
const { isEnabled, modelName } = require("../Assistant/model");

test("the assistant is off unless its provider is configured", () => {
  assert.equal(isEnabled({}), false);
  assert.equal(isEnabled({ ASSISTANT_PROVIDER: "other" }), false);
  assert.equal(isEnabled({ ASSISTANT_PROVIDER: "anthropic" }), false);
  assert.equal(isEnabled({ ASSISTANT_PROVIDER: "openai-compatible", ASSISTANT_MODEL: "m" }), false);
  assert.equal(isEnabled({ ASSISTANT_PROVIDER: "openai-compatible", ASSISTANT_BASE_URL: "http://x/v1" }), false);
});

test("anthropic needs a key and defaults the model", () => {
  const env = { ASSISTANT_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "k" };
  assert.equal(modelName(env), "claude-sonnet-5-5");
  assert.equal(modelName({ ...env, ASSISTANT_MODEL: "claude-x" }), "claude-x");
});

test("openai-compatible needs a base URL and a model, but no key", () => {
  const env = {
    ASSISTANT_PROVIDER: "openai-compatible",
    ASSISTANT_BASE_URL: "http://localhost:11434/v1",
    ASSISTANT_MODEL: "llama3.1",
  };
  assert.equal(isEnabled(env), true);
  assert.equal(modelName(env), "llama3.1");
});

test("the models are built for each provider", () => {
  const settings = (env) => {
    const saved = { ...process.env };
    Object.assign(process.env, env);
    try {
      return require("../Assistant/model").getModelSettings();
    } finally {
      process.env = saved;
    }
  };
  const compatible = settings({ ASSISTANT_PROVIDER: "openai-compatible", ASSISTANT_BASE_URL: "http://x/v1", ASSISTANT_MODEL: "dep" });
  assert.equal(compatible.model.modelId, "dep");
  assert.equal(compatible.providerOptions, undefined);
  const anthropic = settings({ ASSISTANT_PROVIDER: "anthropic", ANTHROPIC_API_KEY: "k" });
  assert.equal(anthropic.model.modelId, "claude-sonnet-5-5");
  assert.equal(anthropic.providerOptions.anthropic.thinking.type, "adaptive");
});
