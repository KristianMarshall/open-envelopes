import { describe, expect, it } from "vitest";
import rowsToShow from "./rowsToShow";

const items = {
  1: { netWorthCatID: 1, netWorthCatDeleted: 0 },
  2: { netWorthCatID: 2, netWorthCatDeleted: 1 },
};
const loaded = [{ netWorthID: 10, netWorthCatID: 1, netWorthAmt: 500 }];

describe("rowsToShow", () => {
  it("keeps an entry just saved that the response is too old to have", () => {
    const saved = { netWorthID: 11, netWorthCatID: 1, newRow: false };
    expect(rowsToShow(loaded, [...loaded, saved], items)).toEqual([...loaded, saved]);
  });

  it("keeps an entry still being added, with no item chosen yet", () => {
    const adding = { netWorthID: 0, netWorthCatID: "", newRow: true };
    expect(rowsToShow(loaded, [adding], items)).toEqual([...loaded, adding]);
  });

  it("shows the response's copy of an added entry once it has it", () => {
    const saved = { netWorthID: 10, netWorthCatID: 1, netWorthAmt: -500, newRow: false };
    expect(rowsToShow(loaded, [saved], items)).toEqual(loaded);
  });

  it("drops an added entry whose item was deleted", () => {
    const saved = { netWorthID: 11, netWorthCatID: 2, newRow: false };
    expect(rowsToShow(loaded, [saved], items)).toEqual(loaded);
  });

  it("drops other rows the response doesn't have", () => {
    const old = { netWorthID: 9, netWorthCatID: 1 };
    expect(rowsToShow(loaded, [old], items)).toEqual(loaded);
  });
});
