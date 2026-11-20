// oidc-provider's storage adapter on the oauthStore table: sessions,
// interactions, grants, authorization codes, refresh tokens and registered
// clients, one row each (model + id, payload as JSON). `new MysqlAdapter(model)`
// is what the provider's `adapter` option wants. JWT access tokens are not
// stored. See docs/features/assistant/plan.md ("MCP server").
const { querySql } = require("../db/db");

const nowSeconds = () => Math.floor(Date.now() / 1000);

const toPayload = (row) =>
  row && {
    ...JSON.parse(row.payload),
    ...(row.consumedAt && { consumed: row.consumedAt }),
  };

class MysqlAdapter {
  constructor(model) {
    this.model = model;
  }

  async upsert(id, payload, expiresIn) {
    const expiresAt = expiresIn ? nowSeconds() + expiresIn : null;
    await querySql(
      `INSERT INTO oauthStore (model, id, payload, grantId, uid, expiresAt)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE payload = VALUES(payload),
         grantId = VALUES(grantId), uid = VALUES(uid),
         expiresAt = VALUES(expiresAt)`,
      [
        this.model,
        id,
        JSON.stringify(payload),
        payload.grantId ?? null,
        payload.uid ?? null,
        expiresAt,
      ],
    );
  }

  async find(id) {
    const [row] = await querySql(
      `SELECT * FROM oauthStore WHERE model = ? AND id = ?
       AND (expiresAt IS NULL OR expiresAt > ?)`,
      [this.model, id, nowSeconds()],
    );
    return toPayload(row);
  }

  async findByUid(uid) {
    const [row] = await querySql(
      `SELECT * FROM oauthStore WHERE model = ? AND uid = ?
       AND (expiresAt IS NULL OR expiresAt > ?)`,
      [this.model, uid, nowSeconds()],
    );
    return toPayload(row);
  }

  async consume(id) {
    await querySql(
      "UPDATE oauthStore SET consumedAt = ? WHERE model = ? AND id = ?",
      [nowSeconds(), this.model, id],
    );
  }

  async destroy(id) {
    await querySql("DELETE FROM oauthStore WHERE model = ? AND id = ?", [
      this.model,
      id,
    ]);
  }

  // Everything issued under a grant (codes, refresh tokens), in any model
  async revokeByGrantId(grantId) {
    await querySql("DELETE FROM oauthStore WHERE grantId = ?", [grantId]);
  }
}

/** Removes expired rows; the sessions store does the same on a timer */
const deleteExpired = () =>
  querySql("DELETE FROM oauthStore WHERE expiresAt < ?", [nowSeconds()]);

module.exports = { MysqlAdapter, deleteExpired };
