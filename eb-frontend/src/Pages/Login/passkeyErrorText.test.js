import { expect, test } from "vitest";
import { passkeyErrorText } from "./passkeyErrorText";

const named = (name, message = "browser text") => Object.assign(new Error(message), { name });

test("a replaced request says nothing", () => {
  expect(passkeyErrorText(named("AbortError"))).toBeNull();
});

test("the browser's refusals get short messages", () => {
  expect(passkeyErrorText(named("NotAllowedError"))).toMatch(/cancelled or timed out/);
  expect(passkeyErrorText(named("InvalidStateError"))).toMatch(/already has a passkey/);
  expect(passkeyErrorText(named("NotSupportedError"))).toMatch(/press Continue/);
});

test("the server's message is shown as it is", () => {
  expect(passkeyErrorText(new Error("401: Passkey not recognised"))).toBe(
    "401: Passkey not recognised",
  );
  expect(passkeyErrorText(undefined)).toBe("Something went wrong. Try again.");
});
