// Encrypts the assistant providers' API keys for the database: AES-256-GCM
// from node:crypto, a random IV per key, the master key from the backend's
// .env (ASSISTANT_SECRET_KEY, 32 random bytes in base64, e.g.
// `openssl rand -base64 32`). The master key never goes into the database, so
// a dump or backup holds no usable key. Losing it means entering the keys
// again. Without it a key can't be saved, but providers without a key work.
const crypto = require("node:crypto");
const ApiError = require("../utils/ApiError");

const masterKey = (env) => {
  if (!env.ASSISTANT_SECRET_KEY) return null;
  const key = Buffer.from(env.ASSISTANT_SECRET_KEY, "base64");
  if (key.length !== 32)
    throw new ApiError(500, "ASSISTANT_SECRET_KEY must be 32 bytes in base64.");
  return key;
};

/** @returns {{ cipher: string, iv: string, tag: string }} base64 strings */
function encryptKey(plainKey, env = process.env) {
  const key = masterKey(env);
  if (!key) throw new ApiError(400, "Set ASSISTANT_SECRET_KEY to store keys.");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plainKey, "utf8"), cipher.final()]);
  return {
    cipher: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
  };
}

/** @throws {ApiError} when the master key is missing or isn't the one that encrypted it */
function decryptKey({ cipher, iv, tag }, env = process.env) {
  const key = masterKey(env);
  if (!key)
    throw new ApiError(500, "Set ASSISTANT_SECRET_KEY to use the stored keys.");
  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([
      decipher.update(Buffer.from(cipher, "base64")),
      decipher.final(),
    ]).toString("utf8");
  } catch (_error) {
    throw new ApiError(500, "The stored key can't be read: enter it again in Settings.");
  }
}

module.exports = { encryptKey, decryptKey };
