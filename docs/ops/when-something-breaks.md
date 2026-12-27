# When something breaks

**Status: reference.** For the hosted households ([how they are set up](hosting-households.md)). The commands run on the server; `smith` stands for the household's name.

**First, tell the family** if it will take more than a few minutes: "Your budget
is down, I'm on it. Nothing is lost: it's backed up every day." Their phone or
computer keeps a copy too, if they set a passphrase in Settings > Backups.

## Find what is down

| What you see | Look at |
| --- | --- |
| Nothing at home answers, your own budget included | Power, internet, then [SWAG](#swag-is-down) |
| Every household is down, but your own budget works | [The households' MariaDB](#the-households-mariadb-is-down) |
| One household is down | [That household](#one-household-is-down) |
| It started right after an update | [An update went wrong](#an-update-went-wrong) |
| The alert is about a backup | [A backup is missing](#a-backup-is-missing) |
| Someone can't sign in | [A lost passkey](#a-lost-passkey) |
| Data is wrong or gone | [Restore a household](#restore-a-household) |

The down alert only says how many households have a problem. Which ones, and why:

```bash
docker logs --tail 20 households-db-watch-1
```

After a power cut or a restart of the server, everything starts again by itself.
Give it five minutes first.

## SWAG is down

```bash
docker ps -a --filter name=swag
docker exec swag nginx -t
docker logs --tail 50 swag
```

- `nginx -t` names the file and line of a mistake in a config. Undo the last
  change there, then `docker restart swag`.
- Browsers warn about the certificate: SWAG's log says why it wasn't renewed.
- SWAG is fine, but nothing opens from outside: check that the domain still
  points at your home's current internet address, and that the router still
  forwards port 443.

## The households' MariaDB is down

```bash
docker ps -a --filter name=households-db
docker logs --tail 50 households-db-mysql-1
df -h
```

- **Stopped:** start the `households-db` stack in Portainer.
- **The disk is full:** free some space, then restart it. Don't delete the
  stack's `mysql_data` volume: every household's budget is in it.
- **It won't start and the log says its files are damaged:** see
  [the server is lost](#the-server-is-lost), from step 2.

## One household is down

```bash
docker ps -a --filter name=budget-smith
docker logs --tail 50 budget-smith-backend-1
```

Restart its stack in Portainer (Stop, then Start). If that doesn't help, the last
lines of the log say what it waits for, usually the database.

## An update went wrong

Stop there: `households.mjs update` does one household at a time and ends at the
first that fails, so the others are still on the old version.

1. In Portainer, open the stack `budget-smith`, change its repository reference
   to the branch of the version before, such as `refs/heads/release-2.56.1`, and
   redeploy it.
2. Open the household's address. If it doesn't work, or numbers are wrong,
   [restore](#restore-a-household) the backup made before the update
   (`before-update` in its name). What they entered since then is lost, so ask
   them first.

The next `households.mjs update` puts it back on `release`, so fix `release`
before running it.

## A backup is missing

```bash
docker logs --tail 20 budget-smith-backup-1
docker exec budget-smith-backup-1 backup.sh now
```

The second makes one now, or says why it can't: usually a full disk or a database
that is down. It looks for a missed backup every hour by itself.

## A lost passkey

- **Someone else in the household can sign in:** they make a **Reset link** in
  Settings > Users.
- **They just restored a backup at a new address:** the tab they restored in
  offers it for an hour: **I'm at a new address**, then their name.
- **Nobody can:** make the link yourself. The first command lists the names:

  ```bash
  docker exec budget-smith-backend-1 node scripts/resetLink.js
  docker exec budget-smith-backend-1 node scripts/resetLink.js "<name>"
  ```

  Whoever has the link has the budget, so call them first, to be sure it's them
  who asked. It works once, for an hour, and replaces their old passkeys.

## Restore a household

They can do it themselves in Settings > Backups > **Restore**, with their
passphrase. From the server, newest backup first:

```bash
docker exec budget-smith-backup-1 ls -1r /backups
docker exec budget-smith-backup-1 backup.sh now before-restore
docker stop budget-smith-backend-1
docker exec budget-smith-backup-1 backup.sh restore <file>
docker start budget-smith-backend-1
```

This replaces their whole budget with the backup. The second line saves it as it
is now, so you can undo the restore the same way; if the database is damaged that
line fails, and you can go on without it. Everyone signs in again afterwards.

A file from the copy elsewhere goes in the household's folder in `BACKUP_ROOT`
first, with its name unchanged.

## The server is lost

You need: the copy of the backups, `households/server.env` and every
`households/<name>.env` (on the computer you send invitations from), and the
password manager.

1. Set up the server, SWAG and the backups folder again, and put the copied
   backups in it ([the notes](hosting-households.md#once)).
2. Make the `households-db` stack.
3. For each household, run the `invite` command again. It uses the secrets in
   `households/smith.env` and makes its database and stack. It ends with an
   invitation: don't send it.
4. Restore each household's newest backup, as above.

Their address stays the same, so their passkeys still work.

## Try a restore

Once before the first family, then every few months. Use your own test household,
never a family's:

1. In your test household, add a purchase called "restore test".
2. Get yesterday's backup of that household from **the copy elsewhere**, not from
   the server's own folder.
3. Restore it, as above.
4. The purchase is gone and the rest is right: the copy works. Write the date
   down.
