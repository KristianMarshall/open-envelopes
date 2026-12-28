# An admin page for the hosted households

**Status: planned 2026-12-27, waiting for a go. Build it on `feature/households-admin`, after the restore from the copy elsewhere has been tried by hand.**

Looking after the [hosted households](../ops/hosting-households.md) takes
commands on two computers: `scripts/households.mjs` where the invitations are
sent from, and `docker exec` on the server for backups, restores and reset links.
This puts them on one page on the first computer. Nothing new runs on the server.

## The page

`node scripts/households.mjs admin` starts it and opens it in the browser. Ctrl+C
stops it.

A row per household:

- **State:** up, down, updating, or not signed up yet.
- **Version:** the commit it runs, and whether `release` has a newer one.
- **Newest backup:** its age, in red when over 26 hours, like the down alert.

Its buttons:

| Button | What it does |
| --- | --- |
| **Back up now** | `backup.sh now` |
| **Update** | A backup named `before-update`, then what `households.mjs update` does. It doesn't update if the backup fails |
| **Restore** | Pick a backup from the list, newest first, and type the household's name. Then the four steps of [Restore a household](../ops/when-something-breaks.md#restore-a-household) |
| **Reset link** | Pick a person; shows their one-time link, with a reminder to call them first |

Above the rows:

- **Invite:** a name and an email address, then what `households.mjs invite` does.
  The invitation opens in Gmail, to read and send. A half-finished invitation is
  finished by sending the same form again, as with the command.
- **Update all:** the test household first, then the others one at a time. It
  stops at the first that fails.

A job shows its progress as it runs, and only one runs at a time.

## How it works

- **The containers** are reached through Portainer, which passes on Docker's own
  API (list, stop, start, and run a command in one). The script already has
  Portainer's address and token, so there is no SSH and no new setting.
- **The code:** the script's functions stay the only way to do each thing, and
  the commands keep working. The page is Node's own `http` server and one HTML
  file: no packages, no build step.
- **What the page needs from Portainer and hasn't been tried:** running a command
  and reading its output and exit code. Phase 1 starts with this. If it can't be
  done, stop and say so.

## Security

The settings file controls all of Portainer, prod included, and the page can
replace a family's budget.

- **It only listens on this computer** (`127.0.0.1`), never the network.
- **Other websites open in the same browser can't use it:** a random key, new at
  each start, is in the link that opens the page and has to come with every
  request, and a request for another host name is refused.
- **Only households:** a name has to be one in `households/`, and a backup one in
  that household's list. The page can't name any other container, so prod and dev
  are out of its reach.
- **No secrets on the page or in its log:** no tokens, passwords or setup codes. A
  reset link shows once, on the page only.

## Not in it

- Anything in a budget. It never reads one.
- Removing a household, SWAG, the copy elsewhere, prod and dev.
- The `rollback` command and updates that run by themselves: a plan of their own
  ([status](../status.md)). They can use this one's "back up, then update".

The commands stay in [when something breaks](../ops/when-something-breaks.md), for
when this computer or Portainer is what's broken.

## Later, if it's wanted: a container in Portainer

It starts on the computer the invitations are sent from. As a stack of its own on
the server it would open from any device at home, without that computer. It isn't
built first because it needs more:

- **A sign-in of its own.** On the network, whoever opens it could replace any
  budget, and it holds the token to all of Portainer. Home network and VPN only,
  never through SWAG to the internet.
- **The settings on the server:** `server.env` and every `<name>.env`, in a folder
  that is backed up, with one copy in charge so the two computers don't differ.
- **Another way to run SQL:** the script starts a MariaDB client with Docker, which
  a container can't do without control of the server's Docker.

So phases 1 to 3 keep the page's own code free of anything that only works on one
computer, and build nothing else for this.

## Phases

1. **Look, and back up** (small): running a command through Portainer, the page
   with every household's state, and **Back up now**.
2. **Invite and update** (small): the script's own functions behind buttons, with
   their progress.
3. **Restore and reset link** (medium): the list, the typed name, and what
   happens when a step fails.

**Tests:** unit tests for the checks on names, backups, the key and the host, and
for the order of the steps and where they stop, against a stand-in for Portainer.
By hand, every button on the test household only.

## Questions

1. **A backup that is only in the copy elsewhere:** should the page upload it, or
   does it go in the household's folder by hand first? Recommended: by hand, since
   it's rare and the page stays simpler.
2. **Which household is the test one,** updated first? Recommended: a line in
   `households/server.env` (`TEST_HOUSEHOLD=`), so no name is in this repository.
