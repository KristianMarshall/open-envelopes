import { expect, test } from "vitest";
import packageInfo from "../../package.json";
import { crashReport } from "./crashReport";

const { version } = packageInfo;

test("a crash is its page, its type and where in the code, without the message", () => {
  const error = new TypeError("Rent: 1200 https://x.ca/assets/rent-1200.js:1:1");
  error.stack = `TypeError: ${error.message}
    at Xe (https://x.ca/assets/Dashboard-B1_x-2.js:2:310)
    at https://x.ca/assets/index-C4.js:9:8
    at async b (https://x.ca/assets/index-C4.js:1:2)
    at c (https://x.ca/assets/index-C4.js:3:4)`;
  expect(crashReport(error, "/")).toEqual({
    page: "Dashboard",
    type: "TypeError",
    place: "Dashboard-B1_x-2.js:2:310 < index-C4.js:9:8 < index-C4.js:1:2",
    version,
  });
});

test("Safari's and Firefox's stacks and the dev server's are read too", () => {
  const stack = "f@https://x.ca/assets/Reports-9.js:4:5\n@http://localhost/src/Pages/Reports/index.jsx?t=17:12:3";
  expect(crashReport({ name: "RangeError", message: "", stack }, "/connect/abc")).toEqual({
    page: "Another page",
    type: "RangeError",
    place: "Reports-9.js:4:5 < Pages/Reports/index.jsx:12:3",
    version,
  });
});

test("something else that was thrown is only told as unknown", () => {
  expect(crashReport("Rent: 1200", "/")).toEqual({ page: "Dashboard", type: "Unknown", place: "", version });
  expect(crashReport(null, "/")).toMatchObject({ type: "Unknown", place: "" });
});
