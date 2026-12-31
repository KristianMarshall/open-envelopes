# An admin page for the hosted households

**Status: in progress. Phases 1 (look, and back up) and 2 (invite and update) are live since 2026-12-28; the setup is in [hosting households](../ops/hosting-households.md#the-admin-page). Inviting isn't tried with a real household yet. Phase 3 is not started.**

Looking after the [hosted households](../ops/hosting-households.md) takes
commands on two computers: `scripts/households.mjs` where the invitations are
sent from, and `docker exec` on the server for backups, restores and reset links.
This puts them on one page that Kristian's phone and laptop can open at home.

Kristian gave the go on 2026-12-28, for a page hosted on the home server instead
of the one-computer page planned first.

## The page

`https://households.ourhippocampus.ca`, on the home network only, behind a
password.

A row per household:

- **State:** up, down, updating, not signed up yet, or budget deleted.
- **Version:** the one it runs, and the one on `release` when that is newer.
- **Newest backup:** its age, in red when over 26 hours, like the down alert.
- **Usage** (Kristian, 2026-12-29): when it was last opened, how many of its people
  were active this week, and under **Activity** the last 30 days' page views and
  pages ([how it works](../code/usage.md)).
- **The assistant's cost** (Kristian, 2026-12-29): about what it cost on Kristian's
  key this month and last, per household and for all of them together.
- **Errors** (Kristian, 2026-12-30): how many this week, and which page or request,
  what kind of error, where in the code and how often, without the error's text.
- **Limits** (Kristian, 2026-12-30): which of the app's limits they ran into and how
  often, such as a PDF for the assistant, apart from the errors.

Its buttons:

| Button | Phase | What it does |
| --- | --- | --- |
| **Back up now** | 1, live | `backup.sh now` |
| **Update** | 2, live | A backup named `before-update`, then the newest `release`. It doesn't update if the backup fails. Only shown when there is an update |
| **Restore** | 3 | Pick a backup from the list, newest first, and type the household's name. Then the four steps of [Restore a household](../ops/when-something-breaks.md#restore-a-household) |
| **Reset link** | 3 | Pick a person; shows their one-time link, with a reminder to call them first |

Above the rows (moved there 2026-12-29, when the list grew):

- **Invite a household:** its name, then the link to copy and send. No email:
  Kristian sends the link their own way (2026-12-28); the command still opens one. A
  half-finished invitation is finished by sending the same name again.
- **Update to** in the top bar, for the page itself (Kristian, 2026-12-28): Portainer
  goes on by itself when it replaces the page that asked. Everyone is signed out.
- **Update all:** the test household first, then the others one at a time. It
  stops at the first that fails.
- **An update waits for quiet** (Kristian, 2026-12-29): while someone has used the
  household in the last 5 minutes, it isn't updated; **Update all** goes on with
  the others meanwhile. After 30 minutes of waiting in all it updates anyway, since
  that only interrupts them for a moment. **Update anyway** and **Cancel** end the
  wait. The requests in the household's own web server log tell, so it can't see
  someone who reads or types for 5 minutes without saving, nor a connected app. It
  looks before the backup and the build, not again before the restart. The command
  on the computer doesn't wait.
- **Search and sort** (Kristian, 2026-12-29), from two households on: what needs
  attention first (a problem or a late backup, then an update), by name, or last
  opened. The device keeps the sort.

Only one job runs at a time. It runs on the server, so it goes on when a phone
locks, and every device that has the page open sees how it goes: its latest line,
or all of them with **Show all** (Kristian, 2026-12-29).

## How it works

- **A Portainer stack of its own,** `households-admin`
  (`docker-compose-households-admin.yml`), so updating the page never touches the
  households or their MariaDB. It is Node's own `http` server
  (`scripts/householdsAdmin.mjs`) and one HTML file
  (`households-admin/page.html`): no packages, no build step.
- **The households are the stacks in Portainer** made with
  `docker-compose-household.yml`. Prod, dev and `households-db` don't have that
  file, so they are never listed and can't be named.
- **The containers** are reached through Portainer, which passes on Docker's own
  API: list, stop, start, and run a command in one. The page has no control of
  the server's Docker itself.
- **The functions of `scripts/households.mjs`** stay the only way to do each
  thing, and the commands keep working. The page imports them.
- **The backups' ages** come from the backups folder, mounted read-only, with the
  down alert's own functions (`scripts/watch.mjs`), so the two never disagree.

## Security

The page holds a token to all of Portainer, prod included, and will be able to
replace a family's budget. So:

- **Home network only.** SWAG refuses everyone else, and no port is published.
  Away from home it takes a VPN into the home network.
- **A password of its own,** 12 characters or more, from the password manager.
  After ten wrong ones nobody can try for 15 minutes. A sign-in lasts 12 hours and
  ends when the container restarts. Not a passkey: that needs a package and a
  place to keep it, for one person on one network.
- **Other websites open in the same browser can't use it:** every change has to
  come from the page's own address, which also stops the households' sites.
- **Only households:** a name has to be one of the stacks above, and in phase 3 a
  backup one in that household's list.
- **No secrets on the page or in its log:** no tokens or passwords. Two links are
  the exception, on the page only: an invitation's, which has the setup code and
  shows for 30 minutes, and a reset link.
- **A Portainer token of its own,** so it can be taken back without touching the
  one in `households/server.env`.

## Settled on 2026-12-28

Hosting it on the server brought these back, and the last two were open before:

- **How it gets in from a phone:** through SWAG, at an address the certificate
  and DNS already cover, instead of a port on the server. That gives HTTPS, so the
  password never crosses the network in the clear.
- **Where the households' settings live:** in Portainer, whose stacks already hold
  every household's variables, and nowhere else: `households/<name>.env` is gone.
  Updating sends a stack its own variables back. Inviting makes new ones, and
  copies the shared ones from another household, so this stack needs none of them.
  A shared setting is still changed in `server.env`, with the command.
- **How to run SQL without the server's Docker:** `invite` runs the MariaDB client
  inside the `households-db` stack's own container, through Portainer, with the
  root password that container already has. The command does the same, so it doesn't
  need Docker on the computer. A database with tables in it is never taken over.
- **A backup that is only in the copy elsewhere** goes in the household's folder by
  hand first. It's rare, and the page stays simpler.
- **The test household,** updated first, is a stack variable (`TEST_HOUSEHOLD`),
  so no name is in this repository.

## Not in it

- Anything in a budget. It never reads one: the usage is page names and counts,
  the assistant's tokens, never its messages, errors without their text, and limits
  without the file.
- Removing a household, SWAG, the copy elsewhere, prod and dev.
- The `rollback` command and updates that run by themselves: a plan of their own
  ([status](../status.md)). They can use this one's "back up, then update".

The commands stay in [when something breaks](../ops/when-something-breaks.md), for
when the server or Portainer is what's broken.

## Phases

1. **Look, and back up** (live 2026-12-28): running a command through Portainer,
   the page with every household's state, and **Back up now**.
2. **Invite and update** (live 2026-12-28): the script's own functions behind
   buttons, with their progress.
3. **Restore and reset link** (medium): the list, the typed name, and what
   happens when a step fails. **First,** the restore from the copy elsewhere is
   [tried by hand](../ops/when-something-breaks.md#try-a-restore).

**Tests:** unit tests (`eb-backend/test/householdsAdmin.test.js`) for signing in,
which households there are and what a button may touch, and later the order of the
steps and where they stop, against a stand-in for Portainer. By hand, every button
on the test household only.
