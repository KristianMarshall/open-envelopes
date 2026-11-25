// The memory notes as a block of the system prompt, and the rules for using
// them. Pure, so it is unit-tested (test/assistantMemory.test.js). The notes
// are in two groups: the household's (every member's assistant sees them,
// with who added each) and the speaker's own. A long list is cut to the
// limits over both groups together: goals and preferences first, then the
// newest of the rest, and the prompt says search_memory finds the others.
const MAX_NOTES = 40;
const MAX_CHARS = 4000;

const FIRST_KINDS = ["goal", "preference"];

/**
 * The notes that go into the prompt, at most `maxNotes` and `maxChars` of
 * text: goals and preferences first, then the others, each group newest first.
 * `notes` come newest first (listMemory). Returns the chosen notes (in that
 * order) and whether some were left out.
 */
const chooseNotes = (notes, { maxNotes = MAX_NOTES, maxChars = MAX_CHARS } = {}) => {
  const ordered = [
    ...notes.filter((note) => FIRST_KINDS.includes(note.memoryKind)),
    ...notes.filter((note) => !FIRST_KINDS.includes(note.memoryKind)),
  ];
  const chosen = [];
  let chars = 0;
  for (const note of ordered) {
    if (chosen.length >= maxNotes || chars + note.memoryText.length > maxChars) break;
    chosen.push(note);
    chars += note.memoryText.length;
  }
  return { chosen, leftOut: chosen.length < ordered.length };
};

const memoryRules = `Memory:
- You keep short notes with remember, update_memory and forget (they run at once, without asking). A note is either the household's (shared: every member's assistant sees it) or only for the person you're talking with. search_memory looks through the notes and this person's earlier chats' summaries, e.g. for "what did we talk about last month?".
- When something worth keeping comes up in conversation, save it then, without being asked, and say so in a few words ("I'll remember that you're paid on the 15th and the last day of the month").
- Remember: how the user budgets and wants help (preference), why they made a change (decision), a target with a date (goal), and lasting facts (pay schedule, yearly bills, which vendor goes in which envelope). Also note advice they turned down, so you don't repeat it ("don't suggest cutting Coffee again").
- Where a note goes: the household's (shared true) for anything about the budget itself: how an envelope is used, pay, bills, vendors, the household's goals and decisions. Personal (shared false) for how this person likes help (short answers, advice they turned down), and whenever they say it's just for them.
- Never store account or card numbers, passwords, anything the user asks you to forget, or guesses. If they ask you to forget something, use forget.
- Keep each note to one short sentence. If a note already covers it, update_memory instead of adding another; that goes for a household note another member added too. Don't note things you can look up with the tools (balances, transactions).`;

const noteLine = (note) => `- [${note.memoryID}] ${note.memoryKind}: ${note.memoryText}`;

/**
 * The memory section of the system prompt: the rules and the notes. `speaker`
 * is the name of the person talking (their own notes are about them).
 */
const memorySection = (notes, speaker, limits) => {
  const { chosen, leftOut } = chooseNotes(notes, limits);
  const household = chosen.filter((note) => note.memoryShared);
  const personal = chosen.filter((note) => !note.memoryShared);
  return [
    memoryRules,
    chosen.length === 0
      ? "You have no notes yet."
      : "The number in brackets is the note's ID, for update_memory and forget.",
    household.length > 0
      ? `Household notes (every member's assistant sees these):\n${household
          .map((note) => `${noteLine(note)} (added by ${note.addedBy ?? "a removed user"})`)
          .join("\n")}`
      : "",
    personal.length > 0
      ? `Your notes about ${speaker} (only ${speaker}'s chats see these):\n${personal.map(noteLine).join("\n")}`
      : "",
    leftOut ? "There are more notes than are listed here; search_memory finds the rest." : "",
  ]
    .filter(Boolean)
    .join("\n");
};

module.exports = { MAX_NOTES, MAX_CHARS, chooseNotes, memorySection };
