# Hosting households at home

**Status: in use. Set up on the home server on 2026-12-27, and the first household signed up that day; a restore from the copy elsewhere is still to be tried.** The friends-and-family beta of [monetization.md](../plans/monetization.md) (phase 3).

Each household gets a stack of its own (`budget-<name>`, from
`docker-compose-server.yml`, like dev and prod, plus
`docker-compose-household.yml`), with its own database and user, at `https://<name>.openenvelopes.ca`.

**Kept apart from prod** (decided 2026-12-21), Kristian's own install from before the households:

- **Households run the `release` branch.** `master` stays prod's own, and a push
  to `release` redeploys nothing by itself.
- **They have a MariaDB of their own** (`docker-compose-households-db.yml`).
- **Still shared:** the server, SWAG and the internet connection.

When something is down or lost: [when something breaks](when-something-breaks.md).

## Once

`*.openenvelopes.ca` already reaches the server, and SWAG's certificate covers
it, so a household needs neither DNS nor a certificate.

1. **Backups folder:** make a folder on the server for the households' backups
   (`BACKUP_ROOT` in the settings below), inside what the server already copies
   to another place: a backup on the same disks is lost with them. Keep nothing
   else in it, since the down alert takes every folder there for a household.
   Docker makes each household's folder in it, owned by root. Then check the copy
   ([below](#the-copy-elsewhere)).
2. **The households' MariaDB:** in Portainer, a Git stack named exactly
   `households-db`, from this repository (it's public, so no sign-in; an
   existing source for it works too), reference `refs/heads/release`, compose
   path `docker-compose-households-db.yml`, with `MARIADB_ROOT_PASSWORD` (a long
   random one, kept in your password manager), `BACKUP_ROOT` (the folder of
   step 1), `WATCH_PING_URL` ([the down alert](#the-down-alert)) and, if 3307 is
   taken, `DB_PORT`.
   Don't forward the port in the router. Its data is in the stack's
   `mysql_data` volume: removing that volume deletes every household's budget.
   The stack also makes the Docker network `households`, and new households use
   its repository and its server.
3. **SWAG joins that network.** In SWAG's stack, give the `swag` service the
   network, keeping the ones it has (`default` when it lists none), then update
   the stack:

   ```yaml
   services:
     swag:
       networks:
         default:
           gw_priority: 1
         households:

   networks:
     households:
       external: true
   ```

   `gw_priority` keeps SWAG's own traffic on the network it used before. It needs
   Docker 28 (`docker version`); an older one ignores it, and SWAG may then reach
   your other apps from an address on `households`. That only matters to an app
   that trusts SWAG by its address: add the `households` network's range to that
   app's trusted proxies.

   SWAG restarts, so every site behind it, prod included, is down for a moment.
4. **One SWAG config for every household:** save this as
   `nginx/proxy-confs/households.subdomain.conf` in SWAG's config folder. Names
   with a config of their own, like the website's, keep it.

   ```nginx
   # Every hosted household: smith.openenvelopes.ca goes to the stack budget-smith
   server {
       listen 443 ssl;
       listen [::]:443 ssl;

       server_name ~^(?<household>[a-z][a-z0-9-]*)\.openenvelopes\.ca$;

       # Not SWAG's main log: its fail2ban reads that one, and blocks an address
       # after a few 401s, which the app's sign-in page gets just by opening
       access_log /config/log/nginx/households.log;

       include /config/nginx/ssl.conf;

       client_max_body_size 0;

       location / {
           include /config/nginx/proxy.conf;
           include /config/nginx/resolver.conf;
           set $upstream_app budget-$household-frontend-1;
           set $upstream_port 80;
           set $upstream_proto http;
           proxy_pass $upstream_proto://$upstream_app:$upstream_port;
       }
   }
   ```

   Then test it, and reload only if the test passes, since SWAG also serves
   prod:

   ```bash
   docker exec swag nginx -t && docker exec swag nginx -s reload
   ```

   SWAG's fail2ban doesn't block home addresses, so a block only shows from
   outside: the site opens at home and nowhere else. To see who is blocked, and
   to let an address back in:

   ```bash
   docker exec swag fail2ban-client banned
   docker exec swag fail2ban-client unban <address>
   ```

5. **Settings,** on the computer you'll send invitations from (it needs Node and
   has to reach Portainer):

   ```bash
   cp households/server.env.example households/server.env
   chmod 600 households/server.env
   ```

   Fill it in; Git ignores it. The Portainer token (My account > Access tokens)
   can control **everything** in Portainer, prod included, so guard the file
   like the server's own password.

## Invite a household

On the [admin page](#the-admin-page): **Invite a household**, type its name, and
after several minutes copy the link and send it to them. The name becomes the web
address and can't change later. The first household of all is invited from the
computer instead, with the command below, since its shared settings are copied to
the ones after it.

From the computer, with a ready-to-send email:

```bash
node scripts/households.mjs invite smith aunt@example.com
```

It makes the database, the secrets and the stack, waits until the address asks for
a setup code, and opens the invitation in Gmail. Read it and press Send. The first
build takes several minutes.

If either stops halfway, fix what it says and do the same again: it goes on with
what's missing. For a household nobody has signed up to yet, it gives the same
link again. The link stops working once someone registers; they invite the rest of
the household in Settings > Users and passkeys. The email's text, the free months
included, is in the script (`gmailLink`).

Make the first one for yourself, and try it on your phone over mobile data.

A household's own settings and secrets are the variables of its stack in
Portainer, and nowhere else. (Before 2.57.19 a copy was kept in
`households/smith.env`. Nothing reads it any more, so delete it.)

## The copy elsewhere

Each household's `backup` container makes a backup a day into its folder. The
server's own backup to another place takes them from there, so there is nothing
else to install. Check once that:

- **It covers the folder.** On TrueNAS: Data Protection > Cloud Sync Tasks, a
  daily task whose folder holds `BACKUP_ROOT`.
- **It is encrypted before it leaves** (Remote Encryption in the task's advanced
  options), since the files hold families' whole budgets. Keep its password in
  your password manager: without it the copy can't be read.
- **It keeps deleted files for a while** (a setting of the storage bucket). A
  task that mirrors the folder also mirrors a mistake.
- **You hear when it fails:** the server's own email alerts are on. The down
  alert below doesn't see this copy.

Then [try a restore](when-something-breaks.md#try-a-restore) from it with your
own test household, before the first family.

## The down alert

The `watch` service of the `households-db` stack opens every household's address
every 5 minutes and looks at the age of its newest backup. It tells
[Healthchecks.io](https://healthchecks.io) how it went, and that sends you an
email when a household is down, when a backup is over 26 hours old, or when it
hears nothing at all: a power cut, no internet, or the server is off. It only
gets the number of households with a problem, never their names. The free plan is
enough. Once:

1. Make an account there and a check called `Households`, with a **period** of 5
   minutes and a **grace time** of 15.
2. Put its ping URL in the stack as `WATCH_PING_URL`, and update the stack.
3. You get an email that it's down, since there's no household yet. That shows
   the emails arrive. It says it's up again once your test household runs.

New households are watched by themselves: `watch` goes by the folders in
`BACKUP_ROOT`. Which household it is, and why, is in the container's log:

```bash
docker logs --tail 20 households-db-watch-1
```

## The admin page

Every household's state, version and newest backup on one page, with buttons to
back one up, update them and invite a new one, for your phone and laptop at home
([plan](../plans/households-admin.md)). What a button started goes on when you
close the page or your phone locks, and every device shows how it goes. It can reach everything in Portainer, so
it is for the home network only. Once:

1. **A Portainer token** for the page alone: My account > Access tokens, called
   `households-admin`.
2. **The stack:** in Portainer, a Git stack named exactly `households-admin`, from
   this repository, reference `refs/heads/release`, compose path
   `docker-compose-households-admin.yml`, with `PORTAINER_URL` (as in
   `server.env`), `PORTAINER_TOKEN` (step 1), `BACKUP_ROOT` (as in the
   `households-db` stack) and `ADMIN_PASSWORD`: a random one from your password
   manager, at least 12 letters and digits (Portainer can cut a `$` out).
   `TEST_HOUSEHOLD` is optional: the name of your own household, which
   **Update all** then does first.
3. **SWAG:** save this as `nginx/proxy-confs/households-admin.subdomain.conf`. If
   your `portainer.subdomain.conf` has `allow` and `deny` lines, use those same
   ones here. Add your VPN's addresses if you have one.

   ```nginx
   # The households' admin page (stack households-admin): home network only
   server {
       listen 443 ssl;
       listen [::]:443 ssl;

       server_name households.ourhippocampus.ca;

       allow 192.168.0.0/24;
       deny all;

       # Not SWAG's main log: its fail2ban reads that one, and the page gets a
       # 401 each time it's opened before signing in
       access_log /config/log/nginx/households-admin.log;

       include /config/nginx/ssl.conf;

       location / {
           include /config/nginx/proxy.conf;
           include /config/nginx/resolver.conf;
           set $upstream_app households-admin-page-1;
           set $upstream_port 8080;
           set $upstream_proto http;
           proxy_pass $upstream_proto://$upstream_app:$upstream_port;
       }
   }
   ```

   Test it, and reload only if the test passes:

   ```bash
   docker exec swag nginx -t && docker exec swag nginx -s reload
   ```

4. **Check the door:** open <https://households.ourhippocampus.ca> at home and
   sign in. Then turn Wi-Fi off on your phone and open it again: it has to say
   **403 Forbidden**. If it shows the page, stop the stack until the `allow` lines
   are right.

To update the page: **Update to** in its top bar, there when it has an update. It's away for a moment, opens again
by itself, and you sign in again. The households don't notice. If it doesn't come
back, look at its stack in Portainer: **Pull and redeploy** there does the same.

## The assistant

Optional: with the `ASSISTANT_` settings in `households/server.env`, every
household's assistant works from the start, on your key, and nobody has to set
it up. Settings > Assistant lists it as "From server settings", without the key,
and it can't be changed or removed there. They can still add a provider of
their own.

- **Use a pay-per-use API key,** not a Claude subscription's token: Anthropic
  [doesn't allow](https://code.claude.com/docs/en/legal-and-compliance)
  serving other people through one.
- **The family beta uses Kristian's own Azure key, with no limit** (decided
  2026-12-24): the same `ASSISTANT_` values as in the app's own env. The app
  counts tokens but has no spending limit of its own, so paying households need
  one first ([monetization.md](../plans/monetization.md)). The
  [admin page](#the-admin-page) shows about what each household's costs you.
- **Web search** is on by default and can cost extra; a household can turn it
  off in Settings > Assistant.
- Changing the key: edit `server.env` and update the households (below).

## Feedback

Optional: comments from **Send feedback** become issues in the private
repository `open-envelopes-feedback` ([how it works](../code/feedback.md)).
Without this, the button opens the app's public issues instead. Once:

1. **The repository:** make it on GitHub as **Private**, with Issues on.
2. **The GitHub App:** open
   [this link](https://github.com/settings/apps/new?name=open-envelopes-feedback&description=Files%20comments%20sent%20from%20Open%20Envelopes&url=https%3A%2F%2Fopenenvelopes.ca&public=false&webhook_active=false&issues=write),
   which fills in the form (Issues: read and write, no webhook, only this
   account), and choose **Create GitHub App**. If the name is taken, change it.
3. **Install it:** Install App, in the app's side menu, then **Only select
   repositories** and `open-envelopes-feedback`.
4. **The key:** note the **App ID** on the app's General page, then add a key
   under Credentials > **Key pairs**, which downloads it. On that computer:

   ```bash
   base64 -w0 open-envelopes-feedback.*.private-key.pem > feedback-key.txt
   ```

   Copy the line from that file in a text editor: copying it from the terminal
   can lose its end, and sending then fails with `DECODER routines::unsupported`
   in the backend's log.

5. **The settings:** put the App ID in `FEEDBACK_GITHUB_APP_ID` and that
   line in `FEEDBACK_GITHUB_KEY`, in `households/server.env`. Households added
   from then on have both; for the ones that exist, update them (below).
6. **Watch the repository:** choose **Watching** on
   [this page](https://github.com/KristianMarshall/open-envelopes-feedback/subscription), so GitHub tells you about new
   comments, and send one from your test household.

Keep the key like a password: delete both files once it is in
`server.env` and your password manager.

## Update the households

1. Try the version on the dev site.
2. Keep the version they have now as a branch, for
   [going back](when-something-breaks.md#an-update-went-wrong), with its number in
   the name:

   ```bash
   git fetch origin && git push origin origin/release:refs/heads/release-2.56.1
   ```

3. Merge `dev` into `release` and push it. That also publishes the images for
   self-hosted installs, and the ones that update themselves take it that night.
4. On the [admin page](#the-admin-page), **Update** your own household and look at
   it, then **Update all**. Each is backed up first (`before-update` in the
   backup's name, kept for 90 days). It goes one household at a time and stops at
   the first whose backup or update fails. One that someone is using waits until
   they've been quiet for 5 minutes, at most 30; **Update anyway** skips that.

The same from the computer, which also gives the households the shared settings
now in `server.env` (the page leaves those as they are):

```bash
node scripts/households.mjs update kristian-test
node scripts/households.mjs update
```

## Remove a household

When the last person deletes their account in the app, their budget is already
gone: the site says so, nobody can register, and the backups wait in
`deleted-<time>` in the household's backups folder until the `backup` container
deletes them 30 days later. Leave the stack running until then, or delete that
folder yourself on time, then follow the steps below. To let the household
start over instead, change `SETUP_CODE` in the variables of its stack in Portainer,
update the stack, then invite `smith` again.

This deletes their budget, so first have them download a backup (Settings >
Backups), which restores into a self-hosted install.

1. Portainer: remove the stack `budget-smith` and its `status` volume.
2. The households' MariaDB, as root, checking the name twice:

   ```sql
   DROP DATABASE budget_smith;
   DROP USER 'budget_smith'@'%';
   ```

   A dash in the household's name is an underscore here.
3. Move its backups folder out of
   `BACKUP_ROOT`, or the down alert keeps reporting it. Delete that folder when
   they no longer need it.
