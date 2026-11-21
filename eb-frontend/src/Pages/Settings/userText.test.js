import { expect, test } from "vitest";
import { Settings } from "luxon";
import { passkeyDetails, userDetails } from "./userText";

Settings.defaultLocale = "en-US";
Settings.defaultZone = "UTC";

test("a user's line says when they joined, their passkeys and last sign-in", () => {
  expect(
    userDetails({
      createdAt: "2022-12-01T10:00:00.000Z",
      passkeys: 2,
      lastSignIn: "2022-12-20T08:00:00.000Z",
    }),
  ).toBe("Joined Dec 1, 2022 · 2 passkeys · last sign-in Dec 20, 2022");
});

test("a passkey's line says when it was added and last used", () => {
  expect(
    passkeyDetails({ created: "2022-12-01T10:00:00.000Z", lastUsed: "2022-12-20T08:00:00.000Z" }),
  ).toBe("Added Dec 1, 2022 · last used Dec 20, 2022");
  expect(passkeyDetails({ created: "2022-12-01T10:00:00.000Z", lastUsed: null })).toBe(
    "Added Dec 1, 2022",
  );
});

test("one passkey, never used to sign in", () => {
  expect(userDetails({ createdAt: "2022-12-01T10:00:00.000Z", passkeys: 1, lastSignIn: null })).toBe(
    "Joined Dec 1, 2022 · 1 passkey · not signed in yet",
  );
});
