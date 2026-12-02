// Prints a one-time reset link for someone who can't sign in with their
// passkey, from the server's own command line (docs/features/device-backups.md,
// phase 3). Passkeys only work at the address they were made at, so after a
// budget is restored onto an install with another address nobody can sign
// in, and Settings > Users (where reset links are usually made) can't be
// reached. Run it in the backend's container:
//
//   docker compose exec backend node scripts/resetLink.js "<name>"
//
// The link works once, for an hour, like one from Settings > Users: it makes
// a new passkey and replaces the person's old ones. Without a name it lists
// the names.
require("dotenv").config({ quiet: true });
const db = require("../db/db");
const { userTable, passkeyLinkTable } = require("../db/queries");

async function main() {
  const name = process.argv[2];
  await db.connectDatabase();
  const user = name && (await userTable.findUserByEmail(name));
  if (!user) {
    const users = await userTable.listUsers(0);
    console.error(name ? `Nobody is named "${name}".` : 'Usage: node scripts/resetLink.js "<name>"');
    console.error(`The household: ${users.map((person) => `"${person.userEmail}"`).join(", ") || "nobody yet"}`);
    process.exitCode = 1;
    return;
  }
  await passkeyLinkTable.cancelResetLinks(user.userID);
  const { token, expires } = await passkeyLinkTable.createLink({
    kind: "reset",
    userID: user.userID,
    createdBy: user.userID,
  });
  const origin = process.env.PUBLIC_URL || (process.env.CORS_ORIGIN ?? "").split(",")[0];
  console.log(`Open this link in the browser ${user.userEmail} will use (it works once, until ${expires.toISOString()}):`);
  console.log(`${origin}/link#${token}`);
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  // The connection pool would keep the process running
  .finally(() => process.exit());
