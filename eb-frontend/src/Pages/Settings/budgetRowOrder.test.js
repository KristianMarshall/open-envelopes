import { describe, expect, test } from "vitest";
import { misplacedIndex, targetIndex } from "./budgetRowOrder";

const group = (catGroupID) => ({ header: true, catGroupID });
const envelope = (categoryID, catGroupID, extra) => ({
  categoryID,
  catGroupID,
  ...extra,
});

describe("misplacedIndex", () => {
  test("is -1 when every envelope is under its heading", () => {
    const rows = [group(3), envelope(5, 3), group(4), envelope(6, 4)];
    expect(misplacedIndex(rows)).toBe(-1);
  });

  test("finds an envelope under another group's heading", () => {
    const rows = [group(3), envelope(5, 3), envelope(7, 4), group(4)];
    expect(misplacedIndex(rows)).toBe(2);
  });

  test("leaves an envelope whose group has no heading", () => {
    expect(misplacedIndex([group(3), envelope(5, 2)])).toBe(-1);
  });

  test("an envelope before any heading is misplaced", () => {
    expect(misplacedIndex([envelope(5, 3), group(3)])).toBe(0);
  });
});

describe("targetIndex", () => {
  const rows = [
    group(3),
    envelope(5, 3),
    envelope(9, 3),
    group(4),
    envelope(6, 4),
    envelope(7, 3), // moved here
  ];

  test("goes by ID among the saved envelopes of its group", () => {
    // Taken out: g3, 5, 9, g4, 6; 7 goes before 9
    expect(targetIndex(rows, 5)).toBe(2);
  });

  test("goes to the end of its group when it has the highest ID", () => {
    const high = [...rows.slice(0, 5), envelope(12, 3)];
    expect(targetIndex(high, 5)).toBe(3);
  });

  test("an unsaved envelope goes first in its group", () => {
    const fresh = [...rows.slice(0, 5), envelope(-1, 3, { newRow: true })];
    expect(targetIndex(fresh, 5)).toBe(1);
  });

  test("skips unsaved envelopes when placing a saved one", () => {
    const list = [
      group(3),
      envelope(-1, 3, { newRow: true }),
      envelope(9, 3),
      group(4),
      envelope(7, 3),
    ];
    expect(targetIndex(list, 4)).toBe(2);
  });

  test("is -1 without a heading", () => {
    expect(targetIndex([group(3), envelope(5, 4)], 1)).toBe(-1);
  });

  test("an empty group takes it right under the heading", () => {
    expect(targetIndex([group(3), group(4), envelope(5, 3)], 2)).toBe(1);
  });
});
