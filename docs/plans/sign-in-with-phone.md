# Sign in with another device

**Status: planned (31 Dec 2026). Mocked up, not agreed, nothing built.**

## The problem

A person's passkey is on their phone. On a computer that doesn't sync with that phone, the browser offers to use the phone through a QR code, but that needs Bluetooth on the computer, as proof that the phone is beside it. A desktop without Bluetooth has no way in. A reset link is the wrong tool: it replaces every passkey the person has.

What works today: **Invite someone** in Settings > Users and passkeys, opened on the computer, makes a second person with a passkey there. It is a workaround, not something to tell people to do.

## The flow

"Another device" is any device where the person is signed in, not only a phone (Kristian, 31 Dec 2026). The pictures show a phone signing in a computer.

![The six screens](sign-in-with-phone/sign-in-with-phone.png)

1. The sign-in page gets **Sign in with another device**.
2. The new device shows a QR code, a short code and a field. A phone or tablet scans the QR code with its own camera, which opens the link; the app needs no scanner. A signed-in device without a camera, such as a laptop, opens Settings > Users and passkeys > **Sign in another device** and enters the short code. Both lead to the same page.
3. The signed-in device shows which device is asking and offers **It's my device**, **Just this once** and **Not me, stop**. Nothing is picked beforehand. Either yes asks for a passkey, even when that device is signed in already.
4. It shows a 6-digit code, which the person types on the new device.
5. After "It's my device", the new device is signed in for the usual 30 days and is offered a passkey of its own. After "Just this once", it opens the budget.
6. The first device says that the new one is signed in, with **Not me, sign it out**.

**When the button shows:** always, on the sign-in page. A browser doesn't tell a site whether it has a passkey, so the page can't know who needs it. Someone who has one rarely sees the button, since the page asks for the passkey by itself as it opens. It isn't there before the first account exists, or in the store app, which signs in through the phone's browser.

The screens never mention Bluetooth, and say "passkey" only where the sign-in page and Settings already do: people don't need to know how it works (Kristian, 31 Dec 2026).

**Just this once** lasts 12 hours at most, without renewing. That session can't add a passkey, make an invite or reset link, remove a person or connect an app, so it can't be turned into lasting access. It doesn't promise to end when the browser closes, since browsers that reopen their tabs keep such cookies.

The approval page opens in the phone's browser, so it also works for people who use the store app, where passkeys don't work.

## The main risk: approving a stranger's screen

Someone opens the sign-in page on their own computer, sends a person the QR code or the short code ("scan this to get your refund") and waits for them to approve. This has been done to Signal users with its [linked devices](https://cloud.google.com/blog/topics/threat-intelligence/russia-targeting-signal-messenger). The standard on such sign-ins, [RFC 10027](https://www.rfc-editor.org/rfc/rfc10027.html), recommends passkeys over Bluetooth first, which is what is missing here.

| Guard | What it stops |
| --- | --- |
| The 6-digit code goes from the signed-in device to the new one | Approving alone signs nobody in. The stranger also has to get the code out of the person within 2 minutes |
| The code works only in the browser that showed the QR code, once, with 3 tries | Guessing, and a photo of the QR code taken by someone else |
| Approving always asks for a passkey | Someone who picks up an unlocked phone or laptop |
| The two internet connections are compared | A stranger elsewhere gets a red warning instead of the usual one |
| "Not me, stop" is as easy to press as the yes buttons | Approving out of habit |
| "Just this once" can't add a passkey | Lasting access from one mistake |
| "Not me, sign it out" on the signed-in device, and later in Settings | Not noticing |

![The usual screen and the warning](sign-in-with-phone/strangers-screen.png)

**What is left.** This is weaker than signing in with a passkey, and no wording changes that. A passkey refuses to work on a fake copy of the site. Here, a fake copy could show a real QR code and pass on the code the person types, and a caller could talk someone into reading it out. The different-connection warning is the main guard against both. It is a warning and not a block, because a device on mobile data or a VPN looks the same.

**Considered:** tapping Approve with no code (one step less, but the Signal attack then works with a single tap), and the new device showing a number to pick on the other device (the stranger just sends the number along with the QR code).

## How it would be built

- **Backend:** `Services/deviceSignIn.service.js`, in memory like `appSignIn.service.js` (a restart only means starting again), so no migration. A request holds the asking session's secret, its browser and system, its address and when it expires (5 minutes; the code 2). The QR code holds only the request's ID, in the link's fragment (`/approve#<id>`). The short code is 8 characters without look-alikes, like the setup code, stands for the same request, and only works for someone who is signed in.
- **Routes** in `Auth.route.js`, under `authRateLimiter`: start, look up, approve (passkey options and verify, with user verification required here, not only preferred), refuse, finish with the code, and whether it was used. "Same connection" compares `req.ip`: equal for IPv4, the same /64 for IPv6. One of each can't be compared, and the page then says that it can't tell and shows the red warning.
- **Session:** `passkeyID` is the passkey that approved it, so removing that one signs the new device out too, until it saves its own. "Just this once" is a flag in the session, checked by one middleware on the routes named above and the connected apps' sign-in.
- **Frontend:** a step in `Pages/Login`, a page `Pages/ApproveSignIn` outside `MainLayout`, and in Settings > Users and passkeys **Sign in another device** (the field for the short code) and a list of the devices signed in this way, each with **Sign out**.
- **New dependency, to agree on:** `qrcode.react` (ISC licence, needs only React) to draw the QR code.
- **Tests:** API rules (wrong code, fourth try, expired, another browser, used twice, what "Just this once" may not do), and the whole flow with two browser contexts. Screens on cover, inner and desktop.
- **Docs:** `docs/code/auth.md`, the user guide and the assistant's copy of it.

## To decide

1. The typed code (suggested), or a tap on the signed-in device alone.
2. Whether `qrcode.react` is fine to add.
