# When something breaks

**Status: reference.** For the hosted households ([how they are set up](hosting-households.md)). The commands run on the server; `smith` stands for the household's name.

**First, tell the family** if it will take more than a few minutes: "Your budget
is down, I'm on it. Nothing is lost: it's backed up every day." Their phone or
computer keeps a copy too, if they set a passphrase in Settings > Backups.

## Find what is down

| What you see | Look at |
| --- | --- |
| Nothing at home answers, prod and the website included | Power, internet, then [SWAG](#swag-is-down) |
| Every household is down, but prod works | [The households' MariaDB](#the-households-mariadb-is-down) |
| One household is down | [That household](#one-household-is-down) |
| It started right after an update | [An update went wrong](#an-update-went-wrong) |
| The alert is about a backup | [A backup is missing](#a-backup-is-missing) |
| It opens at home but not from outside, for one person | SWAG's fail2ban blocked them ([how to see and undo it](hosting-households.md#once), step 4) |
| Someone can't sign in | [A lost passkey](#a-lost-passkey) |
| Data is wrong or gone | [Restore a household](#restore-a-household) |

The down alert only says how many households have a problem. Which ones, and why:

```bash
docker logs --tail 20 households-db-watch-1
```

At home, the [admin page](hosting-households.md#the-admin-page) shows it too.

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

Stop there: an update does one household at a time and ends at the first that
fails, so the others are still on the old version.

1. In Portainer, open the stack `budget-smith`, change its repository reference
   to the branch of the version before, such as `refs/heads/release-2.56.1`, and
   redeploy it.
2. Open the household's address. If it doesn't work, or numbers are wrong,
   [restore](#restore-a-household) the backup made before the update
   (`before-update` in its name). What they entered since then is lost, so ask
   them first.

The next update puts it back on `release`, so fix `release` before that.

## A backup is missing

```bash
docker logs --tail 20 budget-smith-backup-1
docker exec budget-smith-backup-1 backup.sh now
```

The second (or **Back up now** on the [admin page](hosting-households.md#the-admin-page))
makes one now, or says why it can't: usually a full disk or a database
that is down. It looks for a missed backup every hour by itself.

## A lost passkey

- **Someone else in the household can sign in:** they make a **Reset link** in
  Settings > Users and passkeys.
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
passphrase. You can do it for them from the server, without it. Agree on the
backup with them first, and have them close the app: everything entered since is
lost.

1. List the backups, newest first:

   ```bash
   docker exec budget-smith-backup-1 ls -1t /backups
   ```

   Go by this order, not by the times in the names: those are in UTC until the
   app has saved the household's time zone.
2. If the one you need isn't there, put the file from the copy elsewhere in the
   household's folder in `BACKUP_ROOT`, with its name unchanged. It's a plain
   `.sql.gz`; "Restore from a file" in the app only takes the encrypted
   `.sql.gz.enc` files downloaded from the app.
3. Restore it. Only the first line changes:

   ```bash
   H=smith; F=budget-2027-01-15-0300.sql.gz
   docker exec budget-$H-backup-1 backup.sh now before-restore \
     && docker stop budget-$H-backend-1 \
     && docker exec budget-$H-backup-1 backup.sh restore $F \
     && docker start budget-$H-backend-1
   ```

This replaces their whole budget with the backup. It saves the budget as it is
now first (the `before-restore` file), so you can undo the restore the same way.
It stops at the first error:

- **The first backup failed:** the database may be damaged. Run the other three
  lines without it.
- **The restore failed:** the app stays off, so nobody uses half a budget. Try
  again, or restore the `before-restore` file.

Everyone signs in again afterwards.

## The server is lost

You need: the copy of the backups, `households/server.env` (on the computer you
send invitations from), and the password manager.

1. Set up the server, SWAG and the backups folder again, and put the copied
   backups in it ([the notes](hosting-households.md#once)).
2. Make the `households-db` stack.
3. For each household, run the `invite` command again, with the same name. It
   makes a new database, stack and secrets. It ends with an invitation: don't send
   it.
4. Restore each household's newest backup, as above.

Their address stays the same, so their passkeys still work. A household that added
an AI provider of its own in Settings > Assistant types its key in again: it was
locked with a secret that is gone.

**Only one household's stack is gone,** and inviting says its database already
holds a budget: save that budget as a backup in the household's folder in
`BACKUP_ROOT` first,

```bash
docker exec households-db-mysql-1 sh -c 'MYSQL_PWD="$MARIADB_ROOT_PASSWORD" mariadb-dump -uroot --single-transaction --routines --triggers budget_smith' \
  | gzip > budget-2027-01-15-1200.sql.gz
```

then delete the database as in
[Remove a household](hosting-households.md#remove-a-household) (step 2), invite
the same name again, and restore that backup.

## Try a restore

Once before the first family, then every few months. Use your own test household,
never a family's:

1. In your test household, add a purchase called "restore test".
2. Get yesterday's backup of that household from **the copy elsewhere**, not from
   the server's own folder. Move the server's file of that name out of the
   household's folder, and put this one there.
3. Restore it, as above.
4. The purchase is gone and the rest is right: the copy works. Write the date
   down.
