# Household memory for the assistant

**Status: shipped on `dev` (2.26.0, 2026-11-25).** How it works now is in `AGENTS.md` ("Memory").

## Why

Users share one budget, but the assistant's memory is per user: every query in
`db/queries/AssistantMemory.queries.js` is scoped to `req.user.userID`. If one
person explains how an envelope works, the other person's assistant never
learns it. The prompt also never says who is talking or that the budget is
shared (`Assistant/systemPrompt.js` only says "the user").

## Decisions (with the user, 2026-11-24)

- **Two kinds of note:** *Household* (every user's assistant gets it: how an
  envelope works, the pay schedule, yearly bills, which vendor goes where,
  shared goals) and *Personal* (only the person who said it: "keep answers
  short", "don't suggest cutting Coffee again"). The assistant chooses when it
  saves a note, and anyone can switch a note in Settings > Assistant > Memory.
- **Existing notes:** facts, decisions and goals become Household; preferences
  stay Personal.

Defaults settled without asking (say so if any is wrong):

- Any user can edit, switch or delete a household note, as anyone can change
  the shared budget. A personal note belongs to its author only (another user's
  personal note answers 404, as today).
- **Making a note Personal makes it the caller's** (decided 2026-11-24): an
  update that sets `memoryShared` to false also sets `userID` to the caller.
  Otherwise switching another member's household note to Personal would hand
  it to its author and hide it from the caller, and a removed user's note
  (`userID` NULL) would be hidden from everyone, with nobody able to edit or
  delete it.
- The memory switch stays per user. Switched off, *your* chats get no notes
  (household or personal) and can't add any; other users' assistants still
  use the household notes.
- Conversations and their summaries stay private. `search_memory` searches your
  personal notes, the household notes and *your own* conversations, and
  returns a note's `memoryConversationID` only for your own notes (null for
  another member's), as the notes list does.
- Removing a user deletes their personal notes and keeps the household notes
  they added (shown as "added by a removed user").
- The prompt names the person talking and the other members of the household.
  Household notes in the prompt say who added them, so the assistant can say
  "Sam told me Groceries covers household supplies too".
- MCP gets the same tools and the same note scoping (its `ctx.userID` comes
  from the token); it has no system prompt of ours, so there is nothing to add
  there for the person's name.

Out of scope: shared conversations, per-user permissions inside the
household, notes about a specific other member, a way to ask "who changed
this transaction".

## Design

### Database (migration 026, `schemaVersion` 27, and `setupDatabase.sql`)

Migration 025 is stock splits, so this is 026.

```sql
-- MariaDB 12 can't drop and re-add a constraint of the same name in one
-- statement, so the foreign key goes, the column changes, the key comes back
ALTER TABLE assistantMemory DROP FOREIGN KEY assistantMemory_fk_user;
ALTER TABLE assistantMemory
    MODIFY userID MEDIUMINT NULL,
    ADD COLUMN memoryShared BOOLEAN NOT NULL DEFAULT 0 AFTER userID;
ALTER TABLE assistantMemory
    ADD CONSTRAINT assistantMemory_fk_user
        FOREIGN KEY(userID) REFERENCES user(userID) ON DELETE SET NULL;

UPDATE assistantMemory SET memoryShared = 1 WHERE memoryKind <> 'preference';
```

`userID` becomes the author. `ON DELETE SET NULL` keeps a removed user's
household notes; `removeUser` (`User.queries.js`) deletes the user's personal
notes in its transaction before deleting the user, so no personal note is ever
left without an author. (Check the drop/re-add order on MariaDB 12; it may need
two `ALTER TABLE` statements.)

### Queries (`AssistantMemory.queries.js`)

- One `visible` condition used everywhere: `(memoryShared = 1 OR userID = ?)`.
- `listMemory(userID)`: the visible notes, with `memoryShared` and
  `addedBy` (the author's `userEmail`, a `LEFT JOIN user`, `null` for a removed
  one) and `mine` (author is the caller).
- `createMemory(userID, row, conversationID)` stores `memoryShared`.
- `updateMemory` / `deleteMemory`: `WHERE memoryID = ? AND <visible>`;
  404 otherwise. An update that sets `memoryShared` to false also sets
  `userID` to the caller.
- `memoryFromBody` gains `memoryShared: flag` (optional on update; required on
  create, so the tool always decides).
- `searchMemory`: notes by `visible`, conversations still `userID = ?`.
- `memoryConversationID` is returned only for the caller's own notes (null
  otherwise), in `listMemory` and `searchMemory` alike.

### Tools (`Assistant/tools/memory.js`)

- `remember`: `{ kind, text, shared }`. `shared` is a required boolean,
  described as: true for anything about the budget itself (how an envelope is
  used, pay, bills, vendors, household goals), false for how *this person*
  wants help.
- `update_memory`: optional `shared`, so the assistant can move a note when
  asked ("make that just for me").
- The "Remembered: <text>" card adds "(household)" for a shared note
  (`toMuiMessages.js`).

### Prompt

- `systemPrompt.js` takes the speaker and the members:
  "You're talking with <name>. The budget is shared by <name>, <name>; each of
  them has their own chats with you." With one user, only the first sentence.
  The chat route reads the names (`userTable`, the list Settings > Users uses).
- `memoryPrompt.js` (pure, unit-tested): the notes in two groups,
  "Household notes (every member's assistant sees these)" with
  "added by <name>", and "Your notes about <name>". The rules gain where a note
  goes (household for the budget, personal for how this person likes help;
  personal when they say "just for me") and to update a household note rather
  than add a second one. `chooseNotes` keeps its limits over both groups
  together.

### Settings > Assistant > Memory (`MemorySettings.jsx`)

- Each note shows a Household / Personal chip and, for a household note,
  "Added by <name>" (or "you"). The edit dialog gets a "Share with the
  household" switch. Phone layout unchanged otherwise.
- `PATCH /api/assistant/memory/:id` takes `memoryShared`.

## Tests

- Unit: `assistantMemory.test.js` (two groups, names, one-user prompt,
  limits across both, the tool's `shared`), `assistantMemoryQueries.test.js`
  (the scoping with a fake `db/db.js`: a note made personal becomes the
  caller's, another member's conversation ID isn't returned), the
  `toMuiMessages` card title.
- API (`specs/api.spec.js`, "assistant memory"; no inserts): `memoryShared`
  must be a boolean on PATCH; the 404s stay.
- Page (`specs/interactions.spec.js`, the memory test): mock phrase
  "remember for the household <text>" saves a shared fact. A second member
  (made with the invite test's helpers) sees the household note in their
  Settings and in their chat's prompt (a mock phrase that lists the notes it
  got), and not the first user's personal note; switching a note to Personal
  hides it from them; removing the member keeps their household note as "added
  by a removed user". Re-record the Memory section's screenshots.

## Phases and effort

| Phase | What                                                                                         | Effort    |
| ----- | -------------------------------------------------------------------------------------------- | --------- |
| 1     | Migration, queries, `removeUser`, tools, prompt (speaker, members, two groups), unit tests   | ~half day |
| 2     | Settings chip, "Added by" and switch, card title, mock phrases, API and page tests, AGENTS.md | ~3 hours  |

About a day in all. One Opus subagent, both phases (it scopes which user sees
which row, and the prompt wording matters), then the orchestrator's review,
the `@assistant` tests and one full suite.

## Open questions

None left; the defaults above stand unless the user changes them.
