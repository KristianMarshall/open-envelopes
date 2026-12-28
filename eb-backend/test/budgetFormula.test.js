// Working out a budget formula the assistant writes (Assistant/budgetFormula.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const { budgetFromFormula } = require("../Assistant/budgetFormula");

const ref = (id, column = "categoryBudgetFormula") =>
  `REF(COLUMN("${column}"), ROW(${id}))`;
const envelopes = [
  { categoryID: 1, categoryBudget: 2100, monthlyBudget: 4550 },
  { categoryID: 3, categoryBudget: 1200, monthlyBudget: 100 },
  { categoryID: 4, categoryBudget: 120, monthlyBudget: 120, categoryBudgetFormula: `=${ref(3)}/10` },
  { categoryID: 5, categoryBudget: -20, monthlyBudget: -20 },
];
const budget = (formula, ownID) => budgetFromFormula(formula, envelopes, ownID);

test("arithmetic and functions, rounded to cents", () => {
  assert.equal(budget("=12.99*1.13"), 14.68);
  assert.equal(budget("=(450+80)/2"), 265);
  assert.equal(budget("=ROUND(MAX(10, 7)/3, 1) + MIN(2, 5)"), 5.3);
});

test("the pay and other envelopes' budgets, as a budget or a month", () => {
  assert.equal(budget("=INCOME()/50"), 91);
  assert.equal(budget("=PAYCHECK()/10"), 210);
  assert.equal(budget(`=${ref(3)}+${ref(3, "monthlyBudget")}`), 1300);
  assert.equal(budget(`=10-${ref(5)}`), 30);
});

test("a formula that has no number is refused with a reason", () => {
  assert.throws(() => budget("12*2"), /must start with =/);
  assert.throws(() => budget("=12*"), /can't be read/);
  assert.throws(() => budget("=1/0"), /work out to a number/);
  assert.throws(() => budget("=NOPE(1)"), /can't be read/);
  assert.throws(() => budget("=B2/10"), /not cell addresses/);
  assert.throws(() => budget("=SUM(B2:B5)"), /not cell addresses/);
  assert.throws(() => budget(`=${ref(99)}`), /envelope 99, which doesn't exist/);
});

test("a formula can't need its own envelope, directly or through another", () => {
  assert.throws(() => budget(`=${ref(3)}`, 3), /its own|own budget/);
  assert.throws(() => budget(`=${ref(4)}*2`, 3), /own budget/);
  assert.equal(budget(`=${ref(4)}*2`, 5), 240);
});
