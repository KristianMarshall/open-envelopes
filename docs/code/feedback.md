# Send feedback

> An area guide: how this part of the code works now. Start from [AGENTS.md](../../AGENTS.md) (the rules for all code); another area named in quotes is in its [list of area guides](../../AGENTS.md#area-guides). Update this file in the same commit as a change to the area.

**Send feedback**, above Settings in the sidebar, and **Tell us what happened** on the error page. On the installs Kristian runs (the hosted households), a comment becomes an issue in `KristianMarshall/open-envelopes-feedback`, a private repository. On any other install nothing is sent: the button opens a new issue on the app's public repository, with only the version filled in.

**Why a separate repository** (decided 2026-12-24): anyone can read a public repository's issues, GitHub can't hide one of them, and a comment may be about someone's money. One that is safe to share can be copied into a public issue.

**The browser** (`eb-frontend/src/Components/Feedback/`): `useFeedback(error)` asks `GET /api/feedback` (`{ enabled, from, budget }`) when the button is pressed, then shows `FeedbackDialog` (the form) or `PublicFeedbackDialog` (the way to GitHub). The form lists everything that goes along with the comment: who it is from, the page (`feedbackDetails.js`), the version, browser and window size, and on the error page the error's message. Anything added to what is sent must show there too. No screenshot is taken: it would show amounts. When sending fails the comment stays in the form, with Copy. The sample budget has neither button, since it reaches no server, nor does the error page that replaces `MainLayout`.

**The server:** `Routes/Feedback.route.js` checks the comment and takes the sender from the session, never from the form (20 comments per IP per 15 minutes); `utils/feedbackIssue.js` makes the issue (the first line as its title, two labels: the kind and the budget's name); `Services/feedback.service.js` files it. Nothing is kept in the database.

**The key:** `FEEDBACK_GITHUB_APP_ID` and `FEEDBACK_GITHUB_KEY` (the private key file in base64), of a GitHub App that is installed on that one repository and may only write issues. For each comment the server signs a short-lived token with the key and swaps it for one that is good for an hour. An app rather than a personal token because its issues come from the app's name, so GitHub tells Kristian about them (your own issues don't notify you unless you turn that on), and because its key doesn't expire. A household's containers hold the key, so whoever takes over a server could read and write the feedback issues, and nothing else. Making the app: [hosting households](../ops/hosting-households.md#feedback).

**Tests:** `FEEDBACK_SOURCE=mock` (the e2e backend only, so it isn't in the compose files) turns the form on and sends nothing. `eb-backend/test/feedback.test.js` fakes GitHub's answers; no test reaches GitHub, so try one real comment after setting the key.
