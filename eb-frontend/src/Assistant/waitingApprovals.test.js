import { expect, test } from "vitest";
import { waitingApprovals } from "./waitingApprovals";

const call = (id, state) => ({
  type: "tool-create_vendor",
  toolCallId: `call-${id}`,
  state,
  approval: { id },
});
const reply = (...parts) => ({ id: "a", role: "assistant", parts });
const question = { id: "q", role: "user", parts: [{ type: "text", text: "add" }] };

test("the newest reply's waiting changes are listed", () => {
  const messages = [question, reply(call("p1", "approval-requested"), call("p2", "approval-requested"))];
  expect(waitingApprovals(messages)).toEqual(["p1", "p2"]);
});

test("answered and finished changes are left out", () => {
  const messages = [
    question,
    reply(
      call("p1", "approval-responded"),
      call("p2", "output-available"),
      call("p3", "approval-requested"),
      { type: "text", text: "Adding them now." },
    ),
  ];
  expect(waitingApprovals(messages)).toEqual(["p3"]);
});

test("nothing waits after a question or in an empty chat", () => {
  expect(waitingApprovals([question])).toEqual([]);
  expect(waitingApprovals([])).toEqual([]);
});
