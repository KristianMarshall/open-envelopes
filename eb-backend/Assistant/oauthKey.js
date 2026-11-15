// The ES256 key that signs the MCP access tokens. It is made on the first
// start and kept in the oauthStore table (model 'SigningKey'), so tokens
// survive a restart. The provider signs with the private half and the MCP
// endpoint verifies with the public half.
const { generateKeyPair, exportJWK, calculateJwkThumbprint } = require("jose");
const { querySql } = require("../db/db");

const selectKey = async () => {
  const [row] = await querySql(
    "SELECT payload FROM oauthStore WHERE model = 'SigningKey' AND id = 'es256'",
  );
  return row && JSON.parse(row.payload);
};

/** The private JWK, made and stored when there is none yet */
const loadSigningKey = async () => {
  const stored = await selectKey();
  if (stored) return stored;

  const { privateKey } = await generateKeyPair("ES256", { extractable: true });
  const jwk = await exportJWK(privateKey);
  const key = {
    ...jwk,
    use: "sig",
    alg: "ES256",
    kid: await calculateJwkThumbprint(jwk),
  };
  // A second process starting at the same moment keeps the first key
  await querySql(
    `INSERT IGNORE INTO oauthStore (model, id, payload)
     VALUES ('SigningKey', 'es256', ?)`,
    [JSON.stringify(key)],
  );
  return selectKey();
};

/** The public half of a private JWK (what gets published and verified with) */
const publicJwk = ({ d: _d, ...rest }) => rest;

module.exports = { loadSigningKey, publicJwk };
