# Sign in with another device

**Status: shipped (2.63.0, 31 Dec 2026).** How it works now: "Sign in with another device" in [auth.md](../code/auth.md). This page keeps the reasons.

## The problem

A person's passkey is on one device. On another that doesn't sync with it, the browser offers to use the first one through a QR code, but that needs Bluetooth on both, as proof that they are side by side. A device without Bluetooth, such as many desktops, has no way in. A reset link is the wrong tool: it replaces every passkey the person has.

## The flow

Either device can be a phone, a tablet or a computer (Kristian, 31 Dec 2026): a phone signs in a new phone the same way as a desktop. The pictures show two phones.

![The six screens, on two phones](sign-in-with-another-device/screens.png)

1. The sign-in page has **Sign in with another device**.
2. The new device shows a QR code, a short code and a field. A phone or tablet scans the QR code with its own camera, which opens the link; the app needs no scanner. A signed-in device without a camera opens Settings > Users and passkeys > **Sign in another device** and enters the short code. Both lead to the same page.
3. The signed-in device shows which device is asking and offers **It's my device**, **Just this once** and **Not me, stop**. Nothing is picked beforehand. Either yes asks for a passkey, even when that device is signed in already.
4. It shows a 6-digit code, which the person types on the new device.
5. After "It's my device", the new device is signed in for the usual 30 days and is offered a passkey of its own. After "Just this once", it opens the budget.
6. The first device says that the new one is signed in, with **Not me, sign it out**.

**When the button shows:** always, on the sign-in page. A browser doesn't tell a site whether it has a passkey, so the page can't know who needs it. Someone who has one rarely sees the button, since the page asks for the passkey by itself as it opens. It isn't there before the first account exists, or inside the store app, whose sign-in opens the phone's browser: the button is on that page.

The screens never mention Bluetooth, and say "passkey" only where the sign-in page and Settings already did: people don't need to know how it works (Kristian, 31 Dec 2026).

**Just this once** lasts 12 hours at most, without renewing, and can't do what would outlast it: add a passkey, make an invite or reset link, remove a person, connect an app, delete an account, restore a backup or change the backups' passphrase. It doesn't promise to end when the browser closes, since browsers that reopen their tabs keep such cookies.

The approval page opens in the browser, so it also works for people who use the store app, where passkeys don't work.

## The main risk: approving a stranger's screen

Someone opens the sign-in page on their own computer, sends a person the QR code or the short code ("scan this to get your refund") and waits for them to approve. This has been done to Signal users with its [linked devices](https://cloud.google.com/blog/topics/threat-intelligence/russia-targeting-signal-messenger). The standard on such sign-ins, [RFC 10027](https://www.rfc-editor.org/rfc/rfc10027.html), recommends passkeys over Bluetooth first, which is what is missing here.

| Guard | What it stops |
| --- | --- |
| The 6-digit code goes from the signed-in device to the new one | Approving alone signs nobody in. The stranger also has to get the code out of the person within 2 minutes |
| The code works only in the browser that showed the QR code, once, with 3 tries | Guessing, and a photo of the QR code taken by someone else |
| Approving always asks for a passkey, with the fingerprint, face or screen lock | Someone who picks up an unlocked phone or laptop |
| The two internet connections are compared | A stranger elsewhere gets a red warning instead of the usual one |
| "Not me, stop" is as easy to press as the yes buttons | Approving out of habit |
| "Just this once" can't add a passkey | Lasting access from one mistake |
| "Not me, sign it out" on the signed-in device, and later in Settings | Not noticing. Within the hour it also removes a passkey the new device saved |

**What is left.** This is weaker than signing in with a passkey, and no wording changes that. A passkey refuses to work on a fake copy of the site. Here, a fake copy could show a real QR code and pass on the code the person types, and a caller could talk someone into reading it out. The different-connection warning is the main guard against both. It is a warning and not a block, because a device on mobile data or a VPN looks the same.

**The comparison can't always tell**, and then the page says so, with the red warning: when one device uses IPv4 and the other IPv6, and when the server sees local addresses. Two equal local addresses aren't called the same connection, because behind a proxy that `TRUST_PROXY_HOPS` doesn't count, every visitor has the proxy's address, strangers too.

**Considered:** tapping Approve with no code (one step less, but the Signal attack then works with a single tap), the new device showing a number or emoji to pick on the other device (the stranger just sends it along with the QR code), and passing the passkey itself through the server (a browser never hands over a passkey, and a server that held one could sign in as the person).
