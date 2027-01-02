# The app on Google Play

**Status: in progress. Steps 4 to 7 are done, except the Data safety form; next are the release, the demo and the website's page (steps 2 and 3).** On 2027-01-01 the app was created in Play Console, and version 0.3.0 was installed from Google Play through Internal testing, and works. What the app is: [the store app](../code/store-app.md). Why it is the way it is: [the plan](../plans/app-stores.md).

Google's pages were read on 2026-12-31, some of them as copies a few weeks old. Its forms only show with an app in the account, so a question here can be worded a little differently there.

The app's Dashboard in Play Console lists the forms as tasks. What it showed on 2027-01-01 is worked into the steps below.

## In order

1. **The developer account's checks** in Play Console: identity, trader status, an Android phone, then the phone number. **Trader status: non-trader** is allowed for an app that isn't offered in the European Economic Area or the UK ([Google](https://support.google.com/googleplay/android-developer/answer/17594752?hl=en)). A personal account that is a trader has its address and phone number shown to everyone from 2027-03-01, so changing the countries later means changing this too.
2. **Release the app's side** (2.64.0 or later) to `release`, and put [the demo](public-demo.md) online. Google's reviewers have no passkey, so the demo is their way in.
3. **Merge the website's page** `openenvelopes.ca/delete-account/`.
4. **Make the upload key**, once ([below](#the-upload-key)). Done 2027-01-01.
5. **Create the app** in Play Console: name `Open Envelopes: Budget`, English (Canada), app, free, and the package name `ca.openenvelopes.app`. The package name is permanent. Done 2027-01-01.
6. **Fill in the forms** ([below](#the-forms)) and the store page ([listing.md](../../store-app/store/listing.md)). Done 2027-01-01, except **Data safety**, which needs the page of step 3. Check on the Dashboard that **Financial features** is saved.
7. **Build the file** ([below](#the-file-for-google)) and try it on your own phone through **Internal testing**, which works before the release and doesn't count toward the 12 testers. Remove a trial version from the phone first: it is signed with another key and blocks this one. A new test link can take a few hours to work. Done 2027-01-01.
8. **Closed testing**: Canada and the United States, and the testers' Google email addresses (a list, or a Google Group). Each of them opens the link, joins and installs the app. Friends and family get a [household](hosting-households.md) of their own by invitation, since people with their own money in it open the app more; other developers and strangers use the demo; someone who self-hosts uses their own server (Kristian, 2026-12-31).
9. **14 days in a row with at least 12 testers** opted in. Someone who leaves stops counting, so aim for 15 or more. Google also looks at whether they used it and what you did with what they said, so keep notes for the questions that come next.
10. **Apply for production access**, answer those questions, and publish when hosting opens. The review usually takes up to 7 days.

## The upload key

Google signs what people install with a key it keeps. Ours, the upload key, only proves that a new version comes from you. If it is lost, Google can replace it on request, but not in a day.

In an empty folder **outside this repository**, in PowerShell, WSL or a Linux shell with Docker running:

```bash
docker run --rm -it -v "${PWD}:/key" -w /key eclipse-temurin:17-jdk bash -c 'keytool -genkeypair -storetype PKCS12 -keystore open-envelopes-upload.p12 -alias upload -keyalg RSA -keysize 4096 -validity 10000 -dname CN=OpenEnvelopes && base64 -w0 open-envelopes-upload.p12 > store-key.txt'
```

It asks for a new password, twice, and leaves two files. Then:

1. On GitHub, this repository's **Settings > Secrets and variables > Actions > New repository secret**, twice:
   - `STORE_UPLOAD_KEY`: everything in `store-key.txt`
   - `STORE_UPLOAD_KEY_PASSWORD`: the password
2. Put `open-envelopes-upload.p12` and the password in your password manager.
3. Delete `store-key.txt`.

The key and its password never go in the repository, which is public, or in a chat.

## The file for Google

1. Raise `version` and `android.versionCode` in `store-app/app.json`. Google has 0.3.0 with `versionCode` 3, so the next upload needs 4 or more. The same file can go from Internal testing to Closed testing without a new build.
2. GitHub > **Actions > Store app > Run workflow**, the branch `dev`, tick **For Google Play**, and run it. It takes about 8 minutes.
3. Download **open-envelopes-google-play** from the finished run and unzip it.
4. In Play Console, the test's **Create new release**, and drop `app-release.aab` there. The first time, agree to let Google manage the signing key.

The workflow stops when the file isn't signed with your key.

## The forms

Under **Policy and programs > App content**, unless it says otherwise.

| Form | Answer |
| --- | --- |
| Privacy policy | `https://openenvelopes.ca/privacy/` |
| Ads | No |
| Sign in details (Google's pages call it App access) | Yes, then **Add details**. Some of it needs signing in. Add an instruction: "No account is needed. On the first screen, tap Open the demo. It is the whole app on a made-up budget. Real budgets sign in with a passkey, which can't be shared. The AI assistant isn't in the demo: it is an optional part that each household turns on." |
| Content rating | Category: utility, productivity, communication or other. No to violence, sexuality, language, drugs and gambling. It doesn't share a location or sell anything. People in one household see the same budget, but there is no chat between people and no public content. Online content: Yes, since Google names content made by AI as an example. It came out as rated for everyone |
| Target audience | 18 and over |
| News, health, government | No to each |
| Financial features | See below |
| AI-generated content, if it asks | Yes: answers in a chat. Every answer has a report button |
| Category (**Store settings**) | Finance. Contact: `hello@openenvelopes.ca` and `https://openenvelopes.ca` |
| Countries | Canada and the United States |

**Financial features: Other,** and nothing else. The [form](https://support.google.com/googleplay/android-developer/answer/13849271?hl=en) has no choice for budgeting and doesn't explain its choices. "No financial features" would be a stretch for a budget, and "Stock trading and portfolio management" says something the app doesn't do: in the Portfolio people type in what they hold elsewhere, and nobody can trade, get advice or have money managed. If it asks for a description: "A household budget. People enter their own transactions, budgets and holdings. The app doesn't connect to banks, move money, trade or give financial advice." It is a declaration in your name, so read it over. If Google sees it differently, it may ask for an organization account.

### Data safety

Google counts what the web pages in the app send, when we control them, so this is for the hosted households. A budget on someone's own server sends us nothing.

- **Does the app collect or share user data?** It collects. It doesn't share: Microsoft Azure and GitHub handle data for us as service providers, and a household that adds an AI provider of its own sends to it by choice.
- **Encrypted in transit:** yes. The app only opens `https` addresses.
- **Accounts:** people can make one. The sign-in method is "other" (a passkey).
- **Deletion:** yes, `https://openenvelopes.ca/delete-account/`.

| Data | Required or optional | Why |
| --- | --- | --- |
| Personal info: name, email address | Required | App functionality, account management |
| Financial info: purchase history, other financial info (transactions, balances, pay, debts, holdings) | Required | App functionality |
| Photos (receipts given to the assistant) | Optional | App functionality |
| Files and docs (a bank's CSV file given to the assistant) | Optional | App functionality |
| App activity: app interactions (which pages are opened) | Required | Analytics |
| App activity: other user-generated content (notes, chats with the assistant, feedback) | Optional | App functionality |
| App info and performance: crash logs, diagnostics (the error's type and place in the code) | Required | Analytics |

Not collected: location, contacts, calendar, messages, audio, health, web browsing, device or advertising IDs. None of it is "processed ephemerally".

Change this table, Privacy on the website and the form together when the app starts to keep something new.
