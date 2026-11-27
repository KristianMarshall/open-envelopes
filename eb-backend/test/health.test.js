const test = require("node:test");
const assert = require("node:assert/strict");
const { databaseAnswers } = require("../Routes/Health.route.js");

test("the database answers when the query resolves in time", async () => {
  assert.equal(await databaseAnswers(() => Promise.resolve([{ 1: 1 }]), 100), true);
});

test("a failed query is no answer", async () => {
  assert.equal(await databaseAnswers(() => Promise.reject(new Error("ECONNREFUSED")), 100), false);
});

test("a query that takes longer than the limit is no answer", async () => {
  const slow = () => new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(await databaseAnswers(slow, 20), false);
});
