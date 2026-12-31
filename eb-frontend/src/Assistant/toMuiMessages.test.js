import { expect, test, vi } from "vitest";

// utils/api.js reads window.location when it loads, and the tests run in Node
vi.hoisted(() => {
  globalThis.window = { location: { origin: "http://localhost" } };
});

import { toMuiMessages } from "./toMuiMessages";
import { toolLabel } from "./toolLabels";

const messages = [
  { id: "u1", role: "user", parts: [{ type: "text", text: "my accounts?" }] },
  {
    id: "a1",
    role: "assistant",
    parts: [
      { type: "step-start" },
      {
        type: "tool-list_accounts",
        toolCallId: "c1",
        state: "output-available",
        input: {},
        output: [{ accountID: 1 }],
      },
      { type: "text", text: "One account.", state: "done" },
    ],
  },
];

test("text and step parts pass through, a tool part gets MUI's shape and a readable name", () => {
  const [user, assistant] = toMuiMessages(messages, false);
  expect(user.parts).toEqual([{ type: "text", text: "my accounts?" }]);
  expect(assistant.parts[0]).toEqual({ type: "step-start" });
  expect(assistant.parts[1]).toEqual({
    type: "tool",
    toolInvocation: {
      toolCallId: "c1",
      toolName: "Looked up accounts",
      state: "output-available",
      input: {},
      output: [{ accountID: 1 }],
      errorText: undefined,
    },
  });
  expect(assistant.parts[2].text).toBe("One account.");
});

test("only the last message streams, and only while streaming", () => {
  expect(toMuiMessages(messages, true).map((m) => m.status)).toEqual([
    "sent",
    "streaming",
  ]);
  expect(toMuiMessages(messages, false).map((m) => m.status)).toEqual([
    "sent",
    "sent",
  ]);
});

test("a dynamic tool keeps its own name; an unknown tool is shown with spaces", () => {
  const [message] = toMuiMessages(
    [
      {
        id: "a",
        role: "assistant",
        parts: [
          {
            type: "dynamic-tool",
            toolName: "some_new_tool",
            toolCallId: "c",
            state: "input-available",
          },
        ],
      },
    ],
    false,
  );
  expect(message.parts[0].toolInvocation.toolName).toBe("some new tool");
  expect(toolLabel("net_worth")).toBe("Checked net worth");
});

test("a change's card title is the summary the model wrote", () => {
  const [message] = toMuiMessages(
    [
      {
        id: "a2",
        role: "assistant",
        parts: [
          {
            type: "tool-create_vendor",
            toolCallId: "c2",
            state: "approval-requested",
            input: { summary: "Add the vendor Costco", vendorName: "Costco" },
            approval: { id: "ap1" },
          },
        ],
      },
    ],
    false,
  );
  expect(message.parts[0].toolInvocation.toolName).toBe("Add the vendor Costco");
  expect(message.parts[0].toolInvocation.state).toBe("approval-requested");
  expect(message.parts[0].toolInvocation.approvalId).toBe("ap1");
});

test("a remembered note's card title is Remembered and the note", () => {
  const title = (toolName, input) =>
    toMuiMessages(
      [
        {
          id: "a3",
          role: "assistant",
          parts: [{ type: `tool-${toolName}`, toolCallId: "c3", state: "output-available", input }],
        },
      ],
      false,
    )[0].parts[0].toolInvocation.toolName;
  expect(title("remember", { kind: "preference", text: "Keep answers short", shared: false })).toBe(
    "Remembered: Keep answers short",
  );
  expect(title("remember", { kind: "fact", text: "Paid on the 15th", shared: true })).toBe(
    "Remembered: Paid on the 15th (household)",
  );
  expect(title("search_memory", { query: "coffee" })).toBe("Searched memory");
  expect(title("forget", { memoryID: 3 })).toBe("Forgot a note");
});

test("a show_chart call becomes a data-chart part that carries its input", () => {
  const input = { kind: "bar", labels: ["a"], series: [{ name: "s", values: [1] }] };
  const part = (state) => ({ type: "tool-show_chart", toolCallId: "c2", state, input });
  const [message] = toMuiMessages(
    [{ id: "a2", role: "assistant", parts: [part("output-available")] }],
    false,
  );
  expect(message.parts).toEqual([{ type: "data-chart", id: "c2", data: input }]);
  // Still streaming its arguments: nothing to draw yet
  const [streaming] = toMuiMessages(
    [{ id: "a3", role: "assistant", parts: [part("input-streaming")] }],
    true,
  );
  expect(streaming.parts).toEqual([]);
});

test("a message's reasoning parts become one part where the first was", () => {
  const [message] = toMuiMessages(
    [
      {
        id: "a3",
        role: "assistant",
        parts: [
          { type: "reasoning", text: "**First**\nlooking" },
          { type: "tool-list_accounts", toolCallId: "c", state: "input-available", input: {} },
          { type: "reasoning", text: "Second" },
          { type: "text", text: "Done." },
        ],
      },
    ],
    false,
  );
  expect(message.parts.map((part) => part.type)).toEqual([
    "data-reasoning",
    "tool",
    "text",
  ]);
  expect(message.parts[0].data).toEqual({ texts: ["**First**\nlooking", "Second"] });
});

test("reasoning with no text is left out", () => {
  const [message] = toMuiMessages(
    [
      {
        id: "a4",
        role: "assistant",
        parts: [
          { type: "reasoning", text: "" },
          { type: "reasoning", text: "Checking\nmore" },
          { type: "reasoning", text: "  " },
          { type: "text", text: "Done." },
        ],
      },
    ],
    false,
  );
  expect(message.parts[0].data).toEqual({ texts: ["Checking\nmore"] });
  expect(message.parts.map((part) => part.type)).toEqual(["data-reasoning", "text"]);
});

test("a message whose reasoning is all empty gets no reasoning row", () => {
  const [, message] = toMuiMessages(
    [
      { id: "u", role: "user", parts: [{ type: "text", text: "Hi" }] },
      {
        id: "a6",
        role: "assistant",
        parts: [
          { type: "reasoning", text: "" },
          { type: "text", text: "Done." },
        ],
      },
    ],
    false,
  );
  expect(message.parts.map((part) => part.type)).toEqual(["text"]);
});

test("an assistant message with nothing to show is left out unless it is still arriving", () => {
  const messages = [
    { id: "u", role: "user", parts: [{ type: "text", text: "Hi" }] },
    { id: "a", role: "assistant", parts: [] },
    { id: "u2", role: "user", parts: [{ type: "text", text: "Again" }] },
    { id: "a2", role: "assistant", parts: [] },
  ];
  expect(toMuiMessages(messages, false).map((message) => message.id)).toEqual(["u", "u2"]);
  expect(toMuiMessages(messages, true).map((message) => message.id)).toEqual(["u", "u2", "a2"]);
});

test("an attached image's /api URL becomes the backend's full URL", () => {
  const [user] = toMuiMessages(
    [
      {
        id: "u2",
        role: "user",
        parts: [
          { type: "text", text: "this receipt" },
          {
            type: "file",
            mediaType: "image/png",
            filename: "receipt.png",
            url: "/api/assistant/attachments/abc",
          },
        ],
      },
    ],
    false,
  );
  expect(user.parts[1]).toMatchObject({
    type: "file",
    filename: "receipt.png",
    url: expect.stringMatching(/^https?:\/\/.+\/api\/assistant\/attachments\/abc$/),
  });
});

/** The tool card a failed call becomes */
const failedCard = (input, errorText) =>
  toMuiMessages(
    [
      {
        id: "a",
        role: "assistant",
        parts: [
          {
            type: "tool-create_portfolio_activities",
            toolCallId: "c9",
            state: "output-error",
            input,
            errorText,
          },
        ],
      },
    ],
    false,
  )[0].parts[0].toolInvocation;

test("a long tool error shows its first line, and the whole of it is with the arguments", () => {
  const input = { summary: "Import 2 trades", activities: [{ type: "buy" }] };
  const first = `Invalid input for tool create_portfolio_activities: Type validation failed: Value: ${JSON.stringify(input)}.`;
  const errorText = `${first}\nError message: [\n  {\n    "code": "invalid_type"\n  }\n]`;
  const card = failedCard(input, errorText);

  expect(card.errorText).toBe(`${first.slice(0, 120)}…`);
  expect(card.input).toBe(`${JSON.stringify(input, null, 2)}\n\n${errorText}`);
  expect(card.toolName).toBe("Import 2 trades");
});

test("a short error shows as it is, and a broken call's raw input is kept", () => {
  const short = failedCard({ summary: "Buy" }, "Choose a security.");
  expect(short.errorText).toBe("Choose a security.");
  expect(short.input).toEqual({ summary: "Buy" });

  const twoLines = failedCard('{"activities": [', "Bad input.\nMore detail.");
  expect(twoLines.errorText).toBe("Bad input.");
  expect(twoLines.input).toBe('{"activities": [\n\nBad input.\nMore detail.');

  const noInput = failedCard(undefined, "Bad input.\nMore detail.");
  expect(noInput.input).toBe("Bad input.\nMore detail.");
});

test("a web search's card says what it searched for", () => {
  const source = { type: "source-url", sourceId: "s1", url: "https://example.com", title: "Example" };
  const [reply] = toMuiMessages(
    [
      {
        id: "a",
        role: "assistant",
        parts: [
          {
            type: "tool-web_search",
            toolCallId: "w1",
            state: "output-available",
            input: { query: "xeqt holdings" },
            output: [{ url: "https://example.com", title: "Example", pageAge: null }],
            providerExecuted: true,
          },
          source,
          { type: "text", text: "Here's what I found." },
        ],
      },
    ],
    false,
  );
  expect(reply.parts[0].toolInvocation.toolName).toBe("Searched the web: xeqt holdings");
  expect(reply.parts[1]).toEqual({ type: "data-sources", id: "sources", data: { sources: [{ url: source.url, title: source.title }] } });
});

test("a reply's sources become one part, each address once, where the first was", () => {
  const source = (url, title) => ({ type: "source-url", sourceId: url, url, title });
  const [reply] = toMuiMessages(
    [
      {
        id: "a",
        role: "assistant",
        parts: [
          { type: "text", text: "Found it." },
          source("https://a.ca", "A"),
          source("https://b.ca", undefined),
          { type: "text", text: "More." },
          source("https://a.ca", "A"),
        ],
      },
    ],
    false,
  );
  expect(reply.parts.map((part) => part.type)).toEqual(["text", "data-sources", "text"]);
  expect(reply.parts[1].data.sources).toEqual([
    { url: "https://a.ca", title: "A" },
    { url: "https://b.ca", title: undefined },
  ]);
});

test("OpenAI's search names its query, or the page it opened, from its result", () => {
  const card = (output) =>
    toMuiMessages(
      [
        {
          id: "a",
          role: "assistant",
          parts: [{ type: "tool-web_search", toolCallId: "w", state: "output-available", input: {}, output }],
        },
      ],
      false,
    )[0].parts[0].toolInvocation.toolName;
  expect(card({ action: { type: "search", query: "nasdaq hours" } })).toBe("Searched the web: nasdaq hours");
  expect(card({ action: { type: "search", queries: ["a", "b"] } })).toBe("Searched the web: a, b");
  expect(card({ action: { type: "openPage", url: "https://www.thecix.ca/news" } })).toBe(
    "Opened a page: thecix.ca",
  );
  expect(card({ action: { type: "findInPage", url: "https://x.org/p", pattern: "23" } })).toBe(
    "Searched a page: x.org",
  );
  expect(card({})).toBe("Searched the web");
});

test("a question waits for its answer only in the newest message", () => {
  const input = { question: "Which?", options: [{ label: "Rent" }, { label: "Fun" }] };
  const ask = (state, more) => ({
    id: "a",
    role: "assistant",
    parts: [{ type: "tool-ask_question", toolCallId: "q", state, input, ...more }],
  });
  const partOf = (...chat) => toMuiMessages(chat, false)[0]?.parts[0];
  const typed = { id: "u", role: "user", parts: [{ type: "text", text: "Neither" }] };

  expect(partOf(ask("input-available"))).toEqual({
    type: "data-question",
    id: "q",
    data: { ...input, toolCallId: "q", number: 1, count: 1, waiting: true, answers: [] },
  });
  expect(partOf(ask("input-available"), typed).data).toMatchObject({ waiting: false, answers: [] });
  expect(partOf(ask("output-available", { output: { answers: ["Rent"] } })).data).toMatchObject({
    waiting: false,
    answers: ["Rent"],
  });
  // Nothing to show until the whole question has arrived; a broken call is a failed card
  expect(partOf(ask("input-streaming"))).toBeUndefined();
  expect(partOf(ask("output-error", { errorText: "Bad input" })).type).toBe("tool");
});

test("questions asked at once show one by one, up to the first without an answer", () => {
  const ask = (id, answer) => ({
    type: "tool-ask_question",
    toolCallId: id,
    state: answer ? "output-available" : "input-available",
    input: { question: id, options: [] },
    ...(answer && { output: { answers: [answer] } }),
  });
  const shown = (parts, ...more) =>
    toMuiMessages([{ id: "a", role: "assistant", parts }, ...more], false)[0].parts
      .filter((part) => part.type === "data-question")
      .map(({ data }) => [data.toolCallId, `${data.number} of ${data.count}`, data.waiting]);
  const step = { type: "step-start" };

  expect(shown([step, ask("a"), ask("b"), ask("c")])).toEqual([["a", "1 of 3", true]]);
  expect(shown([step, ask("a", "Yes"), ask("b"), ask("c")])).toEqual([
    ["a", "1 of 3", false],
    ["b", "2 of 3", true],
  ]);
  // One asked in a later step is on its own
  expect(shown([step, ask("a", "Yes"), step, ask("b")])).toEqual([
    ["a", "1 of 1", false],
    ["b", "1 of 1", true],
  ]);
  // Typed instead of answering the second: the third never showed
  const typed = { id: "u", role: "user", parts: [{ type: "text", text: "Neither" }] };
  expect(shown([step, ask("a", "Yes"), ask("b"), ask("c")], typed)).toEqual([
    ["a", "1 of 3", false],
    ["b", "2 of 3", false],
  ]);
});
