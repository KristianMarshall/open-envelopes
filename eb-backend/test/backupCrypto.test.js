const { test } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
const {
  passphraseProblem,
  newKey,
  encryptBackup,
  backupSalt,
  decryptWithKey,
  decryptBackup,
} = require("../utils/backupCrypto");

const PASSPHRASE = "correct horse battery staple";
const plain = crypto.randomBytes(5000);

test("a backup encrypted with the household's key decrypts with its passphrase", async () => {
  const key = await newKey(PASSPHRASE);
  const file = encryptBackup(plain, key);
  assert.equal(file.subarray(0, 9).toString(), "EBBACKUP1");
  assert.deepEqual(backupSalt(file), key.salt);
  assert.notEqual(file.indexOf(plain.subarray(0, 64)), 9 + 16 + 12, "the bytes aren't in the clear");
  assert.deepEqual(await decryptBackup(file, PASSPHRASE), plain);
  assert.deepEqual(decryptWithKey(file, key.key), plain);
});

test("each file gets its own IV, so two copies of one backup differ", async () => {
  const key = await newKey(PASSPHRASE);
  assert.notDeepEqual(encryptBackup(plain, key), encryptBackup(plain, key));
});

test("a wrong passphrase or a damaged file is refused", async () => {
  const file = encryptBackup(plain, await newKey(PASSPHRASE));
  await assert.rejects(decryptBackup(file, "not the passphrase"), /Wrong passphrase/);
  const damaged = Buffer.from(file);
  damaged[100] ^= 1;
  await assert.rejects(decryptBackup(damaged, PASSPHRASE), /Wrong passphrase, or the file is damaged/);
});

test("a file that isn't an encrypted backup is refused before any key work", async () => {
  await assert.rejects(decryptBackup(Buffer.from("budget"), PASSPHRASE), /isn't an encrypted backup/);
  await assert.rejects(decryptBackup(Buffer.alloc(200), PASSPHRASE), /isn't an encrypted backup/);
});

test("passphrases are 12 to 200 characters of text", () => {
  assert.equal(passphraseProblem(PASSPHRASE), null);
  assert.match(passphraseProblem("short"), /at least 12/);
  assert.match(passphraseProblem("x".repeat(201)), /at most 200/);
  assert.match(passphraseProblem(123456789012), /must be text/);
  assert.match(passphraseProblem(undefined), /must be text/);
});
