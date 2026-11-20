# Budget assistant, phase 0 spike: findings (2026-11-14)

**Status: reference.** Phase 0 findings; folded into `plan.md` and AGENTS.md.

Throwaway code on branch `worktree-agent-a4a0e6b292718b2d8` (not to be merged):
`eb-backend/Assistant/{chat,mockModel}.js`, `eb-backend/Routes/Assistant.route.js`,
`eb-frontend/src/MuiX/chat.js`, `eb-frontend/src/Assistant/AssistantPanel.jsx`, a
button in `Topbar.jsx`. Run on Node 24.22.2 (also loaded fine in the 22.21 shell).

## Summary

| Step | Result |
| --- | --- |
| 1 MUI X Chat installs | Works. All `@mui/x-*` at 9.18.0 plus `@mui/x-chat` 9.0.0-alpha.22: one `@mui/x-internals` (9.18.0). `@mui/x-telemetry` stays at 9.17.0 (unrelated to internals). |
| 2 AI SDK from CommonJS | Works with a plain `require()`, no ESM trouble. `ai` 7.0.173, `@ai-sdk/anthropic` 4.0.105, `zod` 4.6.7 (yarn wrote the ranges as `"4"`/`"7"`). |
| 3 Mock model | Works (`MockLanguageModelV4` from `ai/test`). |
| 4 Panel | Works. Streaming text and tool calls (read tool) render in `ChatBox`. |
| 5 Approval round trip | **Server side works; MUI X Chat's `createAiSdkAdapter` does NOT complete it.** Approve/Deny just flips the UI state and sends nothing. Plan phase 2 needs a decision (below). |

## Differences from `docs/features/assistant/plan.md` (API names, versions)

- `needsApproval` on a tool still exists (deprecated); the new way is the
  `toolApproval` option of `streamText`: `toolApproval: { create_vendor: "user-approval" }`
  (also `"approved"`, `"denied"`, `{type:"denied", reason}`, or a function of the
  input; one generic function for all tools is allowed too). The plan's `readOnly`
  flag can generate this map.
- Step limit is `stopWhen: isStepCount(5)` (`stepCountIs` is the old name; `isStepCount`
  is what `ai@7` exports, `stepCountIs` is only an alias in the type export list).
- `streamText(...)` result: the instance methods `toUIMessageStream()` and
  `pipeUIMessageStreamToResponse(res)` are deprecated. Use the standalone helpers on
  `result.stream`:
  ```js
  await pipeUIMessageStreamToResponse({
    response: res,
    stream: toUIMessageStream({ stream: result.stream, tools, originalMessages: messages }),
  });
  ```
  `originalMessages` makes the continuation reuse the assistant message id (`start`
  chunk carries `messageId: "a1"`).
- `convertToModelMessages(messages, { tools })` is **async** in v7 (returns a Promise).
- `res` headers set by the helper: `content-type: text/event-stream`,
  `x-accel-buffering: no`, `x-vercel-ai-ui-message-stream: v1`. Streaming through the
  existing `compression` + `helmet` middleware worked without changes (chunks
  arrive one by one with curl). SWAG/nginx must not buffer it (`x-accel-buffering: no`
  is already sent).
- MUI's `createAiSdkAdapter` options: `{ stream: ({ message, messages, signal, ... }) => ReadableStream }`
  (byte stream of SSE is decoded). The `ChatBox` prop is `adapter`.
- `useMuiDocs`' llms.txt exists for the chat docs: `https://llms.mui.com/x-chat/9.0.0-alpha.22/llms.txt`.
- `ChatBox` is imported from `@mui/x-chat`, the adapter from `@mui/x-chat/headless`;
  `src/MuiX/chat.js` re-exports both.

## Message format gotcha (needs a converter, ~20 lines)

MUI keeps messages in its own shape. A tool part is
`{ type: "tool", toolInvocation: { toolCallId, toolName, state, input, output, approvalId, approval } }`.
The AI SDK's `UIMessage` (what `convertToModelMessages` wants) is
`{ type: "tool-<name>", toolCallId, state, input, output, approval: { id, approved, reason } }`.
The adapter's `stream({ messages })` callback gets MUI messages, so the frontend
maps them before posting (see `toUiPart` in `AssistantPanel.jsx`). Doing it on the
server instead is equally possible; either way it is our code, and it must be covered
by a unit test (a pure function).

## Raw streams (mock model, curl with a session cookie)

Question with "vendors":
```
data: {"type":"start"}
data: {"type":"start-step"}
data: {"type":"tool-input-available","toolCallId":"mock-list_vendors-...","toolName":"list_vendors","input":{}}
data: {"type":"tool-output-available","toolCallId":"...","output":[]}
data: {"type":"finish-step"}
data: {"type":"start-step"}
data: {"type":"text-start","id":"t1"} ... text-delta ... {"type":"text-end","id":"t1"}
data: {"type":"finish-step"} / finish / [DONE]
```

"add vendor Spike Test" (the stream stops at the approval request, nothing is written):
```
data: {"type":"tool-input-available","toolCallId":"mock-create_vendor-...","toolName":"create_vendor","input":{"vendorName":"Spike Test"}}
data: {"type":"tool-approval-request","approvalId":"aitxt-5Of3...","toolCallId":"mock-create_vendor-..."}
data: {"type":"finish-step"}
data: {"type":"finish","finishReason":"tool-calls"}
data: [DONE]
```

## The approval flow, exactly

AI SDK 7 is **stateless**: the pause is the end of the stream; the resume is a second
`POST` carrying the whole history in which the assistant message's tool part has
`state: "approval-responded"` and `approval: { id, approved: true|false }`.

Verified by curl against the route (UI-message shape):
```json
{"id":"a1","role":"assistant","parts":[
  {"type":"tool-create_vendor","toolCallId":"c1","state":"approval-responded",
   "input":{"vendorName":"Spike true"},"approval":{"id":"ap1","approved":true}}]}
```
- approved: stream is `start(messageId a1)`, `tool-output-available` (the insert ran:
  vendor row created), then the model's follow-up text.
- denied: `tool-output-denied`, then the follow-up text ("Okay, I did not add it.").
  The mock sees a tool message whose result is `{type:"execution-denied"}`.

Client side with `@mui/x-chat` 9.0.0-alpha.22 (read from the installed sources, then
confirmed in Chromium):

1. `tool-approval-request` becomes a tool part with `state: "approval-requested"`
   and `approvalId`; the built-in widget shows Approve and Deny. Works.
2. A click runs `useChat().addToolApprovalResponse({ id, approved, reason })`, which
   only (a) sets the part to `approval-responded` locally and (b) calls
   `adapter.addToolApprovalResponse?.(...)`, whose return type is `Promise<void>`.
3. **`createAiSdkAdapter({ stream })` has no `addToolApprovalResponse`**, so nothing
   is sent. Observed: after Approve or Deny the widget disappears, **no request**
   is made, no vendor is created, no follow-up text arrives. The docs ("the stream
   continues") describe the state names, not a working AI SDK path.
4. Even with a custom `addToolApprovalResponse` on the adapter, the contract is
   `Promise<void>`: it cannot hand back a stream, and the runtime has no call that
   starts a continuation stream (only `sendMessage`, which adds a user message, and
   `regenerate`, which first removes the assistant run including the approval
   state). So the continuation can't be built from the adapter alone.
5. The AI SDK's `experimental_toolApprovalSecret` (server signs approval requests,
   so a modified client can't forge `approval-responded`; verified: a forged
   continuation gets an `error` chunk with the secret set) adds `signature` to the
   `tool-approval-request` chunk. MUI's `processStream` copies only
   `toolCallId/toolName/input/approvalId` into the tool part, so the signature is
   lost and MUI could never send it back. Without the secret, any logged-in client
   can claim approval (the user is already authenticated and could call the same
   API directly, so the risk is small, but the "ask first" guarantee is then only
   UI-deep, not enforced).

Ideas for phase 2 (not built, per "report instead of workaround"; unverified):
- Ask MUI for support (an adapter hook that returns the continuation stream, or
  `createAiSdkAdapter` handling `addToolApprovalResponse`), and meanwhile
- build our own continuation: our adapter's `addToolApprovalResponse` records the
  decision, a component inside the chat calls the route with the updated history, and
  pushes the result in through the adapter's `subscribe` realtime events
  (`message-updated`), likely without token streaming; or
- make approval a plain message: the panel renders its own Approve/Deny and sends
  "approved" as a normal user message, so the next `streamText` run re-issues the
  call (the model decides), with no `toolApproval` plumbing; or
- skip MUI's approval widget and implement the stream ourselves with
  `@ai-sdk/react` `useChat` (it implements all this, including the signature) and
  render with MUI X Chat's headless parts. New dependency, so a decision for the user.

This changes the plan's claim that "MUI X Chat and the AI SDK both have this flow
built in": the AI SDK side is complete, the MUI side is not (alpha.22).

## The mock model (for e2e)

`eb-backend/Assistant/mockModel.js`, selected by `ASSISTANT_PROVIDER=mock`
(anything else uses `@ai-sdk/anthropic`, model `ASSISTANT_MODEL`, default
`claude-sonnet-5-5`; not run here, no key). It is a `MockLanguageModelV4` whose
`doStream({ prompt })` looks only at the last prompt message:

- last message is a `tool` result: answer in text (the result JSON, or
  "Okay, I did not add it." when the output type is `execution-denied`);
- user text matches `/add vendor (.+)/i`: one `create_vendor` tool call;
- user text contains "vendors": one `list_vendors` call;
- otherwise a canned text.

Streams are built with `simulateReadableStream` (exported by `ai`); a finish chunk needs
`finishReason: { unified, raw }` and the nested `usage` object (see the file). A tool
call is a single `{type:"tool-call", toolCallId, toolName, input: <JSON string>}` chunk.
Tool call IDs include `Date.now()`; tests shouldn't assert on them. Because the
mock is a pure function of the prompt it needs no state, so parallel tests are fine.

## Other notes

- The write tool called `vendorTable.createVendor(vendorTable.vendorFromBody(args, true), req.eventSourceID)`;
  the SSE event for the new vendor went out like any other write (not checked in a
  second tab).
- Session gate: the route sits behind the normal `/api` auth; the 401 for no cookie
  is the existing JSON. Not sending `Accept` didn't matter.
- `abortSignal: AbortSignal.timeout(60_000)` was accepted by `streamText`; the stop
  button (adapter `signal`) aborts the fetch, not tested against a real provider.
- Throwaway dev setup: MariaDB 12.0.2 container `eb-spike-mysql` on 13396, backend
  13093, Vite 13090 (`BACKEND_PROXY_TARGET`, empty `VITE_APP_BACKEND_URL`), sign-in
  by a small Playwright script using `tests/support/passkey.js` (virtual
  authenticator), then the session cookie for curl.
- The Anthropic path was not exercised (no key). Phase 1 must test it once with a real key.

## Follow-up: `useChat` owns the conversation, MUI X Chat only renders it

Result: **yes, it works** (checked in Chromium, mock provider, with
`experimental_toolApprovalSecret` on). Code: `eb-frontend/src/Assistant/AssistantPanel.jsx`
(~70 lines) and `toMuiMessages.js` (~30, a pure function, to unit test).
New dependency: `@ai-sdk/react@4.0.177` (exact; its `ai` dependency is exactly
7.0.173, the same as the backend; pulls in `swr` and `throttleit`). `ai` itself
is now also a frontend dependency (`DefaultChatTransport`,
`lastAssistantMessageIsCompleteWithApprovalResponses`).

How it is wired:
- `useChat({ transport: new DefaultChatTransport({ api, credentials: "include", headers: { "x-tab-id": tabId } }), sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses, onError })`.
- `<ChatBox adapter={adapter} messages={toMuiMessages(chat.messages, isStreaming)} />`
  (controlled `messages`; no `onMessagesChange`: MUI's own optimistic user and
  assistant messages go nowhere, only `chat.messages` is shown).
- Adapter, kept in a `useMemo([])` and reading `useChat` through a ref:
  - `sendMessage({ message, signal })`: `await chat.sendMessage({ text })`, wire
    `signal` abort to `chat.stop()`, then return an **empty closed
    `ReadableStream`**. That gave no duplicate and no empty assistant bubble
    (a stream with no `start` chunk creates no message). Awaiting keeps MUI's
    `isStreaming` true for the whole reply (send button disabled).
  - `addToolApprovalResponse({ id, approved, reason })` forwards to
    `chat.addToolApprovalResponse`. MUI passes `approvalId ?? toolCallId`, and
    `toMuiMessages` sets `approvalId = approval.id`, so the ids match.
- `toMuiMessages`: `tool-<name>` / `dynamic-tool` -> `{ type: "tool", toolInvocation }`;
  text, reasoning, step-start pass through unchanged (same shape, including
  `state`). The conversion drops `approval.signature`, but it is never read back:
  `useChat` keeps the real messages.

Answers:
1. **Streams live, token by token**: text length of the open drawer grew every
   150 ms chunk (136, 148, 172, 196, ...).
2. **Approval works end to end.** "add vendor Spike Test": the card shows
   (tool name, input, Approve, Deny). Approve: `useChat` auto-posts the
   continuation (`sendAutomaticallyWhen`), the vendor is created, the tool
   result and the follow-up text stream in. Deny: shows "Denied" and the
   follow-up text. A second question after an approval works (history goes
   back with the `output-available` tool part).
3. **Signatures round-trip.** With the secret set the request carries
   `approval.signature` and `useChat` sends it back unchanged (seen in the request
   body). A forged continuation by curl (no or bad signature) gets
   `{"type":"error","errorText":"An error occurred."}` and runs nothing. So set
   `experimental_toolApprovalSecret` (a new `.env` value, e.g. `ASSISTANT_APPROVAL_SECRET`).
4. **Stop**: `chat.stop()` ends the stream, the partial text stays, and the next
   question works. But **the Material `ChatBox` in alpha.22 has no stop button at
   all** (send is only disabled while streaming), so we add our own. In the
   spike it sits at the drawer's top, behind the app bar (z-index); a real
   one goes into a composer slot. **Errors**: `useChat` doesn't reject, it calls
   `onError`; the adapter rethrows it after `await sendMessage`, and MUI
   shows its normal error line ("An error occurred.": the backend hides
   the message, fine). Errors in the auto-sent continuation after an approval don't
   pass through the adapter, so MUI doesn't show them: render `chat.error`
   ourselves (not done).
5. **Awkward bits**:
   - No console errors or warnings from MUI during all runs (only the existing
     licence message and the service worker notice).
   - Lint (`react-hooks`) forbids `chatRef.current = chat` in render: assign it in
     a `useEffect` (done).
   - Two sources of truth: MUI still keeps its own message store (it holds the
     user message it adds optimistically and any failed-send state); nothing
     reads it, but features based on it (retry of a failed message, `regenerate`,
     conversation list, saved conversations in phase 5) would not see `useChat`'s
     messages. Retry/regenerate would have to be wired to `chat.regenerate` too.
   - The user message is added twice internally (MUI's and `useChat`'s); only
     `useChat`'s is shown, so nothing visible.
   - Re-renders: every streamed chunk rebuilds `toMuiMessages` (a map over all
     messages); fine for a chat-sized history, memoised on `chat.messages`.
   - A failed request leaves the user message in `useChat`'s history (the next
     request sends it again); `chat.clearError()`/removal policy is a phase 1 choice.
   - Mock model got a 150 ms chunk delay, a "long" and a "boom" trigger for these
     tests; remember these when writing the e2e mock.

Cost of option 1 versus the plan: one dependency (`@ai-sdk/react`, plus `ai` in the
bundle; check bundle size at phase 1), ~100 lines of glue we own, a stop button
and chat-error line of our own, and the double bookkeeping above. Benefit: the
approval flow, signed approvals, auto-continuation, stop and retries come from the
AI SDK's own client instead of us, and the backend route stays plain.
