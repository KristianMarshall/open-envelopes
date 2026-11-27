import { expect, test } from "vitest";
import { SETTINGS_GROUPS, SETTINGS_SECTIONS, visibleGroups } from "./sections";

test("every section has what the routes and the lists need", () => {
  for (const section of SETTINGS_SECTIONS) {
    expect(section.path).toMatch(/^[a-z-]+$/);
    expect(section.title).toBeTruthy();
    expect(section.description).toBeTruthy();
    expect(section.Icon).toBeTruthy();
    expect(typeof section.lazy).toBe("function");
  }
  const paths = SETTINGS_SECTIONS.map((section) => section.path);
  expect(new Set(paths).size).toBe(paths.length);
});

test("Budget Config comes first: a wide page's /settings opens it", () => {
  expect(SETTINGS_SECTIONS[0].path).toBe("budget");
});

test("Connected apps shows only while the MCP server is on", () => {
  const paths = (data) => visibleGroups(data).flatMap((group) => group.sections.map((s) => s.path));
  expect(paths({ mcpEnabled: true })).toContain("connected-apps");
  expect(paths({ mcpEnabled: false })).not.toContain("connected-apps");
  expect(visibleGroups({ mcpEnabled: false })).toHaveLength(SETTINGS_GROUPS.length);
});
