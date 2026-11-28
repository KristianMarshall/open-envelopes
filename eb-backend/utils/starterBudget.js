// The starter accounts and envelopes the getting-started checklist offers
// (docs/features/starter-budget.md), and the request bodies they become. Pure:
// `POST /api/account/starter` and `POST /api/category/starter` insert them
// (Account.queries.js, Category.queries.js). Every name starts with an emoji,
// plain text the user can remove; groups keep plain names.

// Budget accounts at $0, to rename and give their balance today
const STARTER_ACCOUNTS = ["💳 Spending", "💰 Savings", "📈 Investing"];

// $0 envelopes, monthly unless they say otherwise
const STARTER_GROUPS = [
  {
    name: "Housing",
    envelopes: [{ name: "🏠 Rent or Mortgage" }, { name: "💡 Utilities" }, { name: "🌐 Internet" }],
  },
  {
    name: "Transportation",
    envelopes: [{ name: "⛽ Gas" }, { name: "🚗 Car Insurance" }, { name: "🚌 Transit" }],
  },
  {
    name: "Everyday",
    envelopes: [{ name: "🛒 Groceries" }, { name: "🍽️ Eating Out" }, { name: "🧻 Household" }],
  },
  {
    name: "Bills & Subscriptions",
    envelopes: [{ name: "📱 Phone" }, { name: "📺 Streaming" }],
  },
  {
    name: "Irregular",
    envelopes: [{ name: "🎁 Gifts" }, { name: "📅 Yearly Bills", frequency: "yearly" }],
  },
  {
    name: "Savings Goals",
    envelopes: [{ name: "🛟 Emergency Fund" }, { name: "✈️ Vacation" }],
  },
];

/** The starter accounts as `POST /api/account` bodies, starting on `today`. */
const starterAccountBodies = (today) =>
  STARTER_ACCOUNTS.map((accountName) => ({
    accountName,
    startingBalance: 0,
    startingDate: today,
  }));

/**
 * One starter group's envelopes as `POST /api/category` bodies.
 *
 * @param {{ envelopes: { name: string, frequency?: string }[] }} group
 * @param {number} catGroupID - the group's ID once saved
 * @param {{ monthly: number, yearly: number }} frequencyIDs - the timeOpIDs
 */
const starterEnvelopeBodies = (group, catGroupID, frequencyIDs) =>
  group.envelopes.map(({ name, frequency = "monthly" }) => ({
    categoryName: name,
    catGroupID,
    categoryBudget: 0,
    categoryHidden: false,
    timeOpID: frequencyIDs[frequency],
  }));

module.exports = {
  STARTER_ACCOUNTS,
  STARTER_GROUPS,
  starterAccountBodies,
  starterEnvelopeBodies,
};
