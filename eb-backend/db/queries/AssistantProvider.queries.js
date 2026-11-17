// The assistant's providers and their models (Settings > Assistant). A
// provider's body may carry its `models` (the list replaces the saved one:
// entries with a modelID are updated, new ones added, missing ones removed)
// and `providerKey`, the write-only API key: a string sets it, null removes
// it, left out keeps it. A key is encrypted with Assistant/secrets.js and no
// query here returns it; reads give `hasKey` and `providerKeyLast4`.
// These queries use querySql, not the table* helpers: those send each row to
// every open tab as an SSE event, and the row holds the encrypted key.
const ApiError = require("../../utils/ApiError");
const { querySql, transactionWrapper } = require("../db");
const {
  pickColumns,
  id,
  text,
  amount,
  nullable,
  flag,
} = require("../../utils/pickColumns");
const { encryptKey } = require("../../Assistant/secrets");

const KINDS = ["anthropic", "openai-compatible"];

const kind = (value, name) => {
  if (!KINDS.includes(value))
    throw new ApiError(400, `${name} must be ${KINDS.join(" or ")}.`);
  return value;
};

const baseURL = (value, name) => {
  text(500)(value, name);
  try {
    if (/^https?:$/.test(new URL(value).protocol)) return value;
  } catch (_error) {
    // falls through to the error below
  }
  throw new ApiError(400, `${name} must be an http or https URL.`);
};

// Dollars per million tokens
const price = (value, name) => {
  const number = amount(8)(value, name);
  if (number < 0) throw new ApiError(400, `${name} can't be negative.`);
  return number;
};

const reasoningEffort = (value, name) => {
  const supported = ["none", "low", "medium", "high", "xhigh", "max"];
  if (!supported.includes(value))
    throw new ApiError(400, `${name} must be ${supported.join(", ")}.`);
  return value;
};

const providerColumns = {
  providerName: text(100, { allowEmpty: false }),
  providerKind: kind,
  providerBaseURL: nullable(baseURL),
};

const modelColumns = {
  modelID: id,
  modelName: text(200, { allowEmpty: false }),
  modelLabel: text(100, { allowEmpty: false }),
  modelPriceInput: nullable(price),
  modelPriceOutput: nullable(price),
  modelPriceCached: nullable(price),
  modelReasoningEffort: nullable(reasoningEffort),
  modelVision: flag,
};

/**
 * Reads a provider from a request body (see pickColumns): the provider's
 * columns, `providerKey` (the plain key, or null to remove it) and `models`.
 */
function providerFromBody(body, isNew) {
  const provider = pickColumns(body, providerColumns, {
    required: isNew ? ["providerName", "providerKind"] : [],
  });
  if (body.providerKey !== undefined)
    provider.providerKey = nullable(text(500, { allowEmpty: false }))(
      body.providerKey,
      "providerKey",
    );
  if (body.models !== undefined) {
    if (!Array.isArray(body.models) || body.models.length > 50)
      throw new ApiError(400, "models must be a list of at most 50.");
    provider.models = body.models.map((model) =>
      pickColumns(model, modelColumns, {
        required: model?.modelID === undefined ? ["modelName", "modelLabel"] : [],
      }),
    );
  }
  return provider;
}

// The provider's columns for the database: the key becomes ciphertext
function keyColumns(providerKey) {
  if (providerKey === null)
    return {
      providerKeyCipher: null,
      providerKeyIV: null,
      providerKeyTag: null,
      providerKeyLast4: null,
    };
  const { cipher, iv, tag } = encryptKey(providerKey);
  return {
    providerKeyCipher: cipher,
    providerKeyIV: iv,
    providerKeyTag: tag,
    providerKeyLast4: providerKey.slice(-4),
  };
}

const setClause = (columns) =>
  Object.keys(columns)
    .map(() => "?? = ?")
    .join(", ");
const setValues = (columns) => Object.entries(columns).flat();

/** The providers with their models, without keys (`hasKey`, `providerKeyLast4`). */
async function getProviders() {
  const providers = await querySql(
    `SELECT providerID, providerName, providerKind, providerBaseURL,
            providerKeyCipher IS NOT NULL AS hasKey, providerKeyLast4
     FROM assistantProvider ORDER BY providerName, providerID;`,
  );
  const models = await querySql(
    `SELECT * FROM assistantModel ORDER BY modelLabel, modelID;`,
  );
  return providers.map((provider) => ({
    ...provider,
    hasKey: Boolean(provider.hasKey),
    models: models.filter((model) => model.providerID === provider.providerID),
  }));
}

/** Every model with its provider's connection data, the key still encrypted. For Assistant/model.js. */
function getModelRows() {
  return querySql(
    `SELECT m.modelID, m.modelName, m.modelLabel, m.modelPriceInput,
            m.modelPriceOutput, m.modelPriceCached, m.modelReasoningEffort, m.modelVision,
            p.providerID,
            p.providerName, p.providerKind, p.providerBaseURL,
            p.providerKeyCipher, p.providerKeyIV, p.providerKeyTag
     FROM assistantModel m JOIN assistantProvider p USING (providerID)
     ORDER BY p.providerName, p.providerID, m.modelLabel, m.modelID;`,
  );
}

// Makes the saved models the given list
async function saveModels(providerID, models, connection) {
  const saved = await querySql(
    `SELECT modelID FROM assistantModel WHERE providerID = ?;`,
    [providerID],
    connection,
  );
  const savedIDs = saved.map((model) => model.modelID);
  const keptIDs = models.map((model) => model.modelID).filter(Boolean);
  if (keptIDs.some((modelID) => !savedIDs.includes(modelID)))
    throw new ApiError(400, "A model doesn't belong to this provider.");
  const removed = savedIDs.filter((modelID) => !keptIDs.includes(modelID));
  if (removed.length)
    await querySql(`DELETE FROM assistantModel WHERE modelID IN (?);`, [removed], connection);
  for (const { modelID, ...columns } of models) {
    if (modelID === undefined)
      await querySql(
        `INSERT INTO assistantModel SET ?;`,
        [{ providerID, ...columns }],
        connection,
      );
    else if (Object.keys(columns).length)
      await querySql(
        `UPDATE assistantModel SET ${setClause(columns)} WHERE modelID = ?;`,
        [...setValues(columns), modelID],
        connection,
      );
  }
}

async function createProvider(provider) {
  const { models = [], providerKey, ...columns } = provider;
  if (columns.providerKind === "openai-compatible" && !columns.providerBaseURL)
    throw new ApiError(400, "An OpenAI-compatible provider needs a base URL.");
  if (providerKey !== undefined && providerKey !== null)
    Object.assign(columns, keyColumns(providerKey));
  let providerID;
  await transactionWrapper(async (connection) => {
    const result = await querySql(
      `INSERT INTO assistantProvider SET ?;`,
      [columns],
      connection,
    );
    providerID = result.insertId;
    await saveModels(providerID, models, connection);
  });
  return { insertId: providerID };
}

async function updateProvider(providerID, provider) {
  const { models, providerKey, ...columns } = provider;
  if (providerKey !== undefined) Object.assign(columns, keyColumns(providerKey));
  await transactionWrapper(async (connection) => {
    const [existing] = await querySql(
      `SELECT * FROM assistantProvider WHERE providerID = ? FOR UPDATE;`,
      [providerID],
      connection,
    );
    if (!existing) throw new ApiError(400, "That provider doesn't exist.");
    const merged = { ...existing, ...columns };
    if (merged.providerKind === "openai-compatible" && !merged.providerBaseURL)
      throw new ApiError(400, "An OpenAI-compatible provider needs a base URL.");
    if (Object.keys(columns).length)
      await querySql(
        `UPDATE assistantProvider SET ${setClause(columns)} WHERE providerID = ?;`,
        [...setValues(columns), providerID],
        connection,
      );
    if (models) await saveModels(providerID, models, connection);
  });
}

async function deleteProvider(providerID) {
  const result = await querySql(
    `DELETE FROM assistantProvider WHERE providerID = ?;`,
    [providerID],
  );
  if (result.affectedRows === 0)
    throw new ApiError(400, "That provider doesn't exist.");
}

module.exports = {
  providerFromBody,
  getProviders,
  getModelRows,
  createProvider,
  updateProvider,
  deleteProvider,
};
