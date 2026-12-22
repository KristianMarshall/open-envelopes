// The starter envelopes the getting-started checklist offers
// (docs/features/starter-budget.md), and the request bodies they become. Pure:
// `POST /api/category/starter` inserts them (Category.queries.js). Every name
// starts with an emoji, plain text the user can remove; groups keep plain names.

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
  STARTER_GROUPS,
  starterEnvelopeBodies,
};
