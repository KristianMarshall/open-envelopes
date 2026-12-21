# Hosting households at home

**Status: ready for the first household; not yet tried on the real server.** The friends-and-family beta of [monetization.md](../plans/monetization.md) (phase 3).

Each household gets a stack of its own (`budget-<name>`, from
`docker-compose-server.yml`, like dev and prod), with its own database and user
on the shared MariaDB, at `https://<name>.openenvelopes.ca`.

## Once

1. **Settings:** copy `households/server.env.example` to
   `households/server.env` and fill it in. Git ignores it.
2. **Backups folder:** make the folder you set as `BACKUP_ROOT` on the server.
   Docker makes each household's folder in it, owned by root.
3. **DNS and certificate:** `*.openenvelopes.ca` has to reach the server, and
   SWAG's certificate has to cover it. SWAG gets a wildcard certificate only
   with `VALIDATION=dns` (and a `DNSPLUGIN`): add `*.openenvelopes.ca` to
   `EXTRA_DOMAINS`. With `VALIDATION=http`, add each household's full name
   there instead. Certificates are published, so each name would then be
   public.

## Add a household

1. **Run the script,** on any computer with Docker that reaches the MariaDB:

   ```bash
   scripts/add-household.sh smith 3101
   ```

   The name becomes the web address. The port must be free on the server; the
   script only knows the ports of the households in `households/`. It asks for
   the MariaDB admin password, writes `households/smith.env` and prints the
   setup link. It never changes a household that exists.

2. **Portainer:** Stacks > Add stack.
   - Name: `budget-smith`
   - Git Repository, with the same repository and sign-in as the prod stack
   - Repository reference: `refs/heads/master`
   - Compose path: `docker-compose-server.yml`
   - Environment variables: Load variables from .env file, `households/smith.env`

   Deploy, and wait until `backend` and `frontend` are healthy.

3. **SWAG:** save this as `nginx/proxy-confs/budget-smith.subdomain.conf` in
   SWAG's config folder, with the household's name, the server's address and
   the port:

   ```nginx
   server {
       listen 443 ssl;
       listen [::]:443 ssl;

       server_name smith.openenvelopes.ca;

       include /config/nginx/ssl.conf;

       client_max_body_size 0;

       location / {
           include /config/nginx/proxy.conf;
           include /config/nginx/resolver.conf;
           set $upstream_app <the server's address>;
           set $upstream_port 3101;
           set $upstream_proto http;
           proxy_pass $upstream_proto://$upstream_app:$upstream_port;
       }
   }
   ```

   Then `docker exec swag nginx -t` and `docker exec swag nginx -s reload`.

4. **Check** that `https://smith.openenvelopes.ca` asks for a setup code. Don't
   register: the first person to do so owns the budget.

5. **Send the setup link.** It stops working once someone registers. They
   invite the rest of the household in Settings > Users. Tell them:
   - you run the server, so you could technically read their budget;
   - it only opens from Canada and the US (the router's allowlist);
   - to set a passphrase in Settings > Backups, so their devices keep copies.

Keep `households/smith.env` private. Portainer has the same values.

## Update the households

A push to `master` redeploys prod only. Once prod runs well, use Pull and
redeploy on each `budget-` stack.

## Remove a household

This deletes their budget, so first have them download a backup (Settings >
Backups), which restores into a self-hosted install.

1. Portainer: remove the stack `budget-smith` and its `status` volume.
2. SWAG: delete its conf and reload.
3. MariaDB, as the admin, checking the name twice:

   ```sql
   DROP DATABASE budget_smith;
   DROP USER 'budget_smith'@'%';
   ```

   A dash in the household's name is an underscore here.
4. Delete `households/smith.env`, and its backups folder when they no longer
   need it.
