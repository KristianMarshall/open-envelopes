import { expect, test } from "vitest";
import { pageBreakpointQuery } from "./usePageMediaQuery";

test("without a drawer it is the breakpoint itself", () => {
  expect(pageBreakpointQuery("up", 1050, 0)).toBe("(min-width:1050px)");
  expect(pageBreakpointQuery("down", 600, 0)).toBe("(max-width:599.95px)");
});

test("the drawer's width moves the breakpoint right", () => {
  expect(pageBreakpointQuery("up", 1050, 380)).toBe("(min-width:1430px)");
  expect(pageBreakpointQuery("down", 600, 380)).toBe("(max-width:979.95px)");
});
