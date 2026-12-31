# Sign in on a computer with your phone

**Status: planned (31 Dec 2026). Mocked up, not agreed, nothing built.**

## The problem

A person's passkey is on their phone. On a computer that doesn't sync with that phone, the browser offers to use the phone through a QR code, but that needs Bluetooth on the computer, as proof that the phone is beside it. A desktop without Bluetooth has no way in. A reset link is the wrong tool: it replaces every passkey the person has.

What works today: **Invite someone** in Settings > Users and passkeys, opened on the computer, makes a second person with a passkey there. It is a workaround, not something to tell people to do.

## The flow

![The six screens](sign-in-with-phone/sign-in-with-phone.png)

1. The sign-in page gets **Sign in with your phone**.
2. The computer shows a QR code and a field for a code. The phone's own camera opens the link; the app needs no scanner.
3. The phone shows which computer is asking and offers **It's my computer**, **Just this once** and **Not me, stop**. Nothing is picked beforehand. Either yes asks for the phone's passkey, even when the phone is signed in already.
4. The phone shows a 6-digit code, which the person types on the computer.
5. After "It's my computer", the computer is signed in for the usual 30 days and is offered a passkey of its own. After "Just this once", it opens the budget.
6. The phone says that the computer is signed in, with **Not me, sign it out**.

The screens never mention Bluetooth, and say "passkey" only where the sign-in page and Settings already do: people don't need to know how it works (Kristian, 31 Dec 2026). The offer in step 5 is to "skip your phone next time".

**Just this once** lasts 12 hours at most, without renewing. That session can't add a passkey, make an invite or reset link, remove a person or connect an app, so it can't be turned into lasting access. It doesn't promise to end when the browser closes, since browsers that reopen their tabs keep such cookies.

The approval page opens in the phone's browser, so it also works for people who use the store app, where passkeys don't work.

## The main risk: approving a stranger's screen

Someone opens the sign-in page on their own computer, sends a person the QR code ("scan this to get your refund") and waits for them to approve. This has been done to Signal users with its [linked devices](https://cloud.google.com/blog/topics/threat-intelligence/russia-targeting-signal-messenger). The standard on such sign-ins, [RFC 10027](https://www.rfc-editor.org/rfc/rfc10027.html), recommends passkeys over Bluetooth first, which is what is missing here.

| Guard | What it stops |
| --- | --- |
| The code goes from the phone to the computer | Approving alone signs nobody in. The stranger also has to get the code out of the person within 2 minutes |
| The code works only in the browser that showed the QR code, once, with 3 tries | Guessing, and a photo of the QR code taken by someone else |
| The phone always asks for its passkey | Someone who picks up an unlocked phone |
| The phone compares the two internet connections | A stranger elsewhere gets a red warning instead of the usual one |
| "Not me, stop" is as easy to press as the yes buttons | Approving out of habit |
| "Just this once" can't add a passkey | Lasting access from one mistake |
| "Not me, sign it out" on the phone, and later in Settings | Not noticing |

![The usual screen and the warning](sign-in-with-phone/strangers-screen.png)

**What is left.** This is weaker than signing in with a passkey, and no wording changes that. A passkey refuses to work on a fake copy of the site. Here, a fake copy could show a real QR code and pass on the code the person types, and a caller could talk someone into reading it out. The different-connection warning is the main guard against both. It is a warning and not a block, because a phone on mobile data or a VPN looks the same.

**Considered:** tapping Approve with no code (one step less, but the Signal attack then works with a single tap), and the computer showing a number to pick on the phone (the stranger just sends the number along with the QR code).

## How it would be built

- **Backend:** `Services/phoneSignIn.service.js`, in memory like `appSignIn.service.js` (a restart only means starting again), so no migration. A request holds the asking session's secret, its browser and system, its address and when it expires (5 minutes; the code 2). The QR code holds only the request's ID, in the link's fragment (`/approve#<id>`).
- **Routes** in `Auth.route.js`, under `authRateLimiter`: start, look up, approve (passkey options and verify, with user verification required here, not only preferred), refuse, finish with the code, and whether it was used. "Same connection" compares `req.ip`: equal for IPv4, the same /64 for IPv6. One of each can't be compared, and the phone then says that it can't tell and shows the red warning.
- **Session:** `passkeyID` is the phone's passkey, so removing that one signs the computer out too, until the computer saves its own. "Just this once" is a flag in the session, checked by one middleware on the routes named above and the connected apps' sign-in.
- **Frontend:** a step in `Pages/Login`, a page `Pages/ApproveSignIn` outside `MainLayout`, and in Settings > Users and passkeys a list of computers signed in with the phone, each with **Sign out**.
- **New dependency, to agree on:** `qrcode.react` (ISC licence, needs only React) to draw the QR code.
- **Tests:** API rules (wrong code, fourth try, expired, another browser, used twice, what "Just this once" may not do), and the whole flow with two browser contexts. Screens on cover, inner and desktop.
- **Docs:** `docs/code/auth.md`, the user guide and the assistant's copy of it.

## To decide

1. The typed code (suggested), or a tap on the phone alone.
2. Whether `qrcode.react` is fine to add.
