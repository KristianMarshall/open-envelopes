import { expect, test } from "vitest";
import { firstRequest } from "./firstRequest";

const envelope = (categoryID, categoryName, Balance) => ({ categoryID, categoryName, Balance });
const AVAILABLE = envelope(1, "Available to Budget", 900);

test("moves $5 from the fullest envelope to the emptiest, never Available to Budget", () => {
  expect(
    firstRequest([AVAILABLE, envelope(3, "Rent", 40), envelope(4, "🛒 Groceries", 120), envelope(5, "Fun", -10)]),
  ).toBe("Move $5 from 🛒 Groceries to Fun");
});

test("asks a question when there's nothing to move, or nowhere to move it", () => {
  const question = "How is my budget doing this month?";
  expect(firstRequest([])).toBe(question);
  expect(firstRequest([AVAILABLE, envelope(3, "Rent", 40)])).toBe(question);
  expect(firstRequest([AVAILABLE, envelope(3, "Rent", 4.99), envelope(4, "Fun", 0)])).toBe(question);
});
