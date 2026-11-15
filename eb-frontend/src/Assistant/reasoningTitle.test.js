import { expect, test } from "vitest";
import { reasoningTitle } from "./reasoningTitle";

test("uses the first non-empty line as the reasoning disclosure title", () => {
  expect(reasoningTitle("\n**Revising budget allocations**\nMore detail follows.")).toBe(
    "Revising budget allocations",
  );
});

test("uses the streaming label before a reasoning line arrives", () => {
  expect(reasoningTitle("\n  ")).toBe("Thinking…");
});
