# Deleting your own account

**Status: built (v2.41.0), decided 2026-12-21.** How it works now is in [auth.md](../code/auth.md) ("Deleting your own account") and [self-hosting.md](../code/self-hosting.md) ("A deleted budget's backups").

## In short

Settings > Users gets a **Delete my account** button. If other people share the
budget, only your account goes. If you are the last person, the whole budget
goes with it, and nobody can register on that address again until you set a new
setup code.

## What the stores require

Checked on 2026-12-21.

| Rule | Apple | Google |
| --- | --- | --- |
| Start deletion inside the app | yes | yes |
| Delete the account's data too, not only disable the account | yes | yes |
| Say what is kept, and why | yes | yes |
| Confirm it's really you | allowed, if not needlessly hard | not covered |
| A web page to ask for deletion without the app | no | **yes**, its address goes in Play Console |

Before this, a person couldn't remove themselves (`DELETE /api/users/:id`
answers 400), so the last person had no way out at all.

## What happens

**Other people remain**

- Deleted: your account, passkeys, assistant chats and images, personal notes,
  connected apps, open invites you made, and the list of your backup devices.
  You are signed out everywhere.
- Also deleted: household notes you wrote. Removing someone else keeps these.
  They are the one shared thing stored under a person's name, and Apple expects
  shared content to go too.
- Kept: the budget. It belongs to the household, and transactions don't record
  who entered them.

**You are the last person**

- The dialog says the whole budget will be deleted, and offers a backup
  download first.
- Every table is emptied and the starting rows put back, in one database
  transaction: it all happens or none of it does.
- The server's backups are deleted 30 days later (below).

**Both ways**

- You confirm with your passkey, so someone holding your unlocked phone can't do it.
- The dialog names which of the two cases applies. If that changed while it was
  open, the server refuses and the dialog asks again.
- This device's encrypted backup copies are removed.

## Keeping strangers out

An empty user list reopens registration. The setup code alone isn't enough: it
can be unset, and anyone who had the old setup link still knows it.

So the same transaction marks registration **closed** and remembers a hash of
the setup code in use. Registering, and restoring a backup from the setup
screen, stay refused until `SETUP_CODE` is changed to a new value and the
backend restarted. The sign-in screen says the budget was deleted, and how to
start again.

## The last person's backups: kept 30 days

The server keeps backups for up to about 13 months, and they hold everything.
Deleting them at once was simpler; **Kristian chose 30 days**, which leaves a
way back and matches the hosting plan.

The backend can only read the backups folder, so it asks the backup container
through the status folder, as a restore does. The container moves the backups to
a `deleted-<time>` folder, so whoever starts the next budget on that server
never sees them, and deletes the folder 30 days later.

## Limits to state in the privacy policy

- When one person leaves a shared budget, older backups still hold their
  account until they expire (up to about 13 months). Restoring one brings the
  account back. Editing old backups would risk damaging them.
- Encrypted copies on other devices, and files someone downloaded, can't be
  reached.
- Copies you make of the server yourself (off-site, snapshots) are yours to delete.

## Not in this change

- **Google's web page.** It belongs on openenvelopes.ca, in the site's own
  repository: how to delete from a browser, and an address to write to. It must
  be live before the Play listing is submitted.
- **A button in the store app.** Passkeys don't work in its web view
  ([app stores](../plans/app-stores.md)), so there the page says to open the
  budget in the phone's browser. Before the stores' review the app should open
  this page in its browser window itself, as it does for signing in: both
  stores want deletion to start in the app.
- The privacy policy, and removing a hosted household's stack after its budget
  is deleted.

## Sources

- [Apple: Offering account deletion in your app](https://developer.apple.com/support/offering-account-deletion-in-your-app/)
- [Google: account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en)
- [Google: User Data policy](https://support.google.com/googleplay/android-developer/answer/10144311?hl=en)
