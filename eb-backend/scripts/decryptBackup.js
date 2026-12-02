// Decrypts a backup downloaded from Settings > Backups (or kept on a device)
// into the plain .sql.gz that scripts/backup.sh made, for restoring by hand
// (docs/features/device-backups.md):
//
//   node scripts/decryptBackup.js budget-2026-12-01-0302.sql.gz.enc
//
// It asks for the passphrase and writes the file without `.enc` beside it.
const fs = require("fs");
const readline = require("readline");
const { decryptBackup } = require("../utils/backupCrypto");

async function main() {
  const input = process.argv[2];
  if (!input || !input.endsWith(".enc")) {
    console.error("Usage: node scripts/decryptBackup.js <backup>.sql.gz.enc");
    process.exit(1);
  }
  const output = input.slice(0, -".enc".length);
  if (fs.existsSync(output)) {
    console.error(`${output} exists already; move it first.`);
    process.exit(1);
  }
  const prompt = readline.createInterface({ input: process.stdin, output: process.stderr });
  const passphrase = await new Promise((resolve) => prompt.question("Passphrase: ", resolve));
  prompt.close();
  const plain = await decryptBackup(fs.readFileSync(input), passphrase);
  fs.writeFileSync(output, plain, { mode: 0o600 });
  console.error(`Wrote ${output}.`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
