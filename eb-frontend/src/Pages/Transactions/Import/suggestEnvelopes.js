// Suggests an envelope for each of the file's transactions. Past transactions
// are the memory: there are no rules to keep. Pure.
import { placeKey } from "./placeName";

export const AVAILABLE_TO_BUDGET = 1;
export const ACCOUNT_TRANSFER = 2;

// For the first file, when there is nothing to learn from: common words in a
// description, and what an envelope for them is called. First match wins.
const COMMON = [
  {
    words:
      /\b(pharmacy|pharma|drug mart|drugs?|clinic|dental|dentist|optical)\b/,
    envelope: /pharm|health|medic|dental/,
  },
  {
    words: /\b(gas|petro|esso|shell|fuel|ultramar|chevron)\b/,
    envelope: /\bgas\b|fuel|\bcar\b|auto|transport/,
  },
  {
    words:
      /coffee|\bcafe\b|restaurant|bistro|pizz|burger|sushi|\bgrill\b|\bpub\b|diner|bakery|starbucks|tim hortons|mcdonald|subway|doordash|skip ?the ?dishes|uber ?eats/,
    envelope: /eating|dining|restaurant|take ?-?out|coffee/,
  },
  {
    words:
      /grocer|supermarket|\w+mart\b|foods?\b|loblaw|sobeys|metro\b|no frills|farm boy|costco/,
    envelope: /grocer|\bfood\b/,
  },
  {
    words: /\b(transit|uber|taxi|parking|via rail|presto)\b/,
    envelope: /transit|transport|travel|\bcar\b/,
  },
  {
    words: /\b(netflix|spotify|disney|crave|prime video|youtube)\b/,
    envelope: /subscription|stream|entertain|\bfun\b/,
  },
  {
    words: /\b(hydro|electric|energy|enbridge|water)\b/,
    envelope: /hydro|electric|utilit|energy/,
  },
  {
    words: /\b(rogers|bell|telus|fido|koodo|wireless|mobile)\b/,
    envelope: /phone|mobile|cell/,
  },
  { words: /\binsurance\b/, envelope: /insur/ },
  {
    words: /\b(vet|veterinary|pet|pets)\b/,
    envelope: /\bpets?\b|\bvet\b|\bdog\b|\bcat\b/,
  },
  { words: /\b(gym|fitness|yoga)\b/, envelope: /gym|fitness|health|sport/ },
];

const isOpen = (category) => category && !category.categoryDeleted;

/**
 * What past transactions say: the newest one's envelope per vendor and per
 * place.
 *
 * @param {object[]} transactions - Newest first, without starting balances
 */
function learn(transactions, categoryMap, vendorMap) {
  const learned = new Map();
  for (const { categoryID, vendorID, transactionMemo } of transactions) {
    if (!isOpen(categoryMap[categoryID])) continue;
    const place = placeKey(transactionMemo);
    const vendor = vendorMap[vendorID]?.vendorName.toLowerCase();
    for (const key of [vendor && `vendor ${vendor}`, place && `place ${place}`])
      if (key && !learned.has(key)) learned.set(key, categoryID);
  }
  return learned;
}

/**
 * @param {object[]} rows - From toRows
 * @param {{ transactions, categories, vendors }} budget - `transactions` of
 *   every account, newest first, without starting balances
 * @returns {{ place: string, categoryID: number | null }[]} per row; `place`
 *   groups the rows one choice fills
 */
export function suggestEnvelopes(rows, { transactions, categories, vendors }) {
  const categoryMap = Object.fromEntries(
    categories.map((category) => [category.categoryID, category]),
  );
  const vendorMap = Object.fromEntries(
    vendors.map((vendor) => [vendor.vendorID, vendor]),
  );
  const learned = learn(transactions, categoryMap, vendorMap);
  // "FreshMart" for "FRESHMART #12 DOWNTOWN"
  const byVendor = (place) =>
    vendors
      .filter(({ vendorName }) => {
        const name = placeKey(vendorName);
        return name && ` ${place} `.includes(` ${name} `);
      })
      .map(({ vendorName }) =>
        learned.get(`vendor ${vendorName.toLowerCase()}`),
      )
      .find(Boolean);
  const open = categories.filter(isOpen);
  const own = open
    .filter(
      ({ categoryID }) =>
        ![AVAILABLE_TO_BUDGET, ACCOUNT_TRANSFER].includes(categoryID),
    )
    .map(({ categoryID, categoryName }) => ({
      categoryID,
      // Without a leading emoji
      name: placeKey(categoryName),
    }))
    // "Gas Bill" before "Gas"
    .sort((a, b) => b.name.length - a.name.length);

  const places = rows.map((row) => placeKey(row.vendorName || row.memo));
  // A place only money came from is income; one with spending had a refund
  const spendsAt = new Set(places.filter((_, i) => rows[i].amount < 0));

  const byName = (name) =>
    open.find((category) => placeKey(category.categoryName) === placeKey(name))
      ?.categoryID;
  const byWords = (place) =>
    own.find(({ name }) => name && ` ${place} `.includes(` ${name} `)) ??
    COMMON.filter(({ words }) => words.test(place))
      .map(({ envelope }) => own.find(({ name }) => envelope.test(name)))
      .find(Boolean);

  return rows.map((row, index) => {
    const place = places[index];
    const categoryID =
      (row.envelopeName ? byName(row.envelopeName) : null) ??
      learned.get(`vendor ${row.vendorName.toLowerCase()}`) ??
      learned.get(`place ${placeKey(row.memo)}`) ??
      byVendor(place) ??
      (row.amount > 0 && !spendsAt.has(place) ? AVAILABLE_TO_BUDGET : null) ??
      byWords(place)?.categoryID;
    return { place, categoryID: categoryID || null };
  });
}

/** The user's envelopes used most, the choices offered first. */
export function topEnvelopes(categories, usedIDs, count = 3) {
  const uses = new Map();
  for (const id of usedIDs) uses.set(id, (uses.get(id) ?? 0) + 1);
  return categories
    .filter(
      (category) =>
        isOpen(category) &&
        !category.categoryHidden &&
        ![AVAILABLE_TO_BUDGET, ACCOUNT_TRANSFER].includes(category.categoryID),
    )
    .sort(
      (a, b) => (uses.get(b.categoryID) ?? 0) - (uses.get(a.categoryID) ?? 0),
    )
    .slice(0, count);
}
