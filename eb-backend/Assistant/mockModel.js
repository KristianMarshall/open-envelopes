// A scripted language model for ASSISTANT_PROVIDER=mock (the e2e tests; the AI
// SDK's own test model). It reads only the newest message of the prompt, and
// leaves the page line the chat route adds to it (pageContext.js) out of the
// text it matches:
//   a user message with images -> "I see N image(s)." (checked first)
//   a user message with CSV files -> "I see N file(s)." (a CSV reaches the model as text "Attached file <name>:")
//   a read tool's result     -> answers in text, saying how many items came back
//   a denied tool call       -> says nothing was changed
//   a change's result        -> says it was made
//   "add vendors <a> and <b>" -> calls create_vendor twice, in one step
//   "add vendor <name>"      -> calls create_vendor (a change: needs approval)
//   "delete vendor <id>"     -> calls delete_vendor
//   "set up my budget"       -> calls read_setup_guide, then "Let's set up your budget."
//   "where am i"             -> says the page and layout of the page line
//                               ("You're on transactions, beside the page.")
//   "show me how to add an account" -> calls start_tour (accounts), then the browser tools' "Here it is."
//   "what's on screen"       -> calls read_screen, then says how many rows came back
//   "how does got paid work" -> calls read_user_guide, then "The user guide explains it: ..."
//   "search the web for <text>" -> with the web_search tool: a search the
//                               provider runs (call and result in the same
//                               step), two sources and "Here's what I found.";
//                               without it, "This model can't search the web."
//   "import 2 transactions"  -> calls create_transactions with 2 rows (one at
//                               an existing vendor, one at a new one)
//   "import a statement into <id>" -> calls import_transactions with 2 rows
//                               ("with pending <id> at <n>": the bank has it too)
//   "rename account <id> to <name>", "delete account <id>",
//   "set account <id> to <n>" (its starting balance), "leave account <id> out
//   of net worth"            -> the account tools
//   "budget envelope <id> with <formula>" -> calls update_envelope with it
//   "split xeqt <n> for <m>" -> calls create_portfolio_activities with one
//                               split of XEQT.TO in the TFSA
//   "check splits"           -> calls get_portfolio, then says how many
//                               splitHints came back
//   "buy <n> xeqt"           -> calls create_portfolio_activities with one buy
//   "import portfolio trades" -> calls create_portfolio_activities, a sale
//                               listed before the buy it needs
//   "delete activities <a> and <b>" -> calls delete_portfolio_activities
//   "show portfolio buys"    -> calls open_page, then set_grid_view (a filter on
//                               the Type column), in one step
//   "link account <a> to net worth item <b>" -> calls preview_net_worth_link,
//                               then link_net_worth_item with its token
//   "remember for the household <text>" -> calls remember with kind fact,
//                               shared (no approval)
//   "remember <text>"        -> calls remember with kind preference, personal
//   "which notes"            -> says who it is talking with and the note
//                               lines of its system prompt ("Talking with
//                               <name>. Notes: [3] fact: ... | ..."), so a
//                               test can see which notes a user's chat gets
//   "Summarize the conversation below" (the summary call, answered by
//                               doGenerate) -> a canned summary
//   "show transactions over N" -> calls open_page, then set_grid_view (a filter),
//                                in one step (browser tools: the panel answers)
//   "chart spending by envelope" -> calls open_page, then set_grid_view with a
//                                column chart of spent per envelope, in one step
//   "add suggested except <name>" -> calls list_suggested_transactions, then
//                               create_transactions with the others
//   "skip suggested <name>", "never suggest <name>" -> the list, then
//                               skip_suggested_transactions for its date or for good
//   "suggest <name> again"   -> the list, then restore_suggested_transactions
//   "help me pick an envelope" -> calls ask_question (one answer), then
//                                "You picked <answer>."
//   "help me plan my pay"    -> calls ask_question three times, in one step
//   "help me pick some bills" -> calls ask_question (several answers)
//   text with "chart"        -> calls show_chart with fixed data
//   text with "accounts"     -> calls list_accounts
//   text with "vendors"      -> calls list_vendors
//   text with "boom"         -> fails, to show the chat's error line
//   anything else            -> a canned answer
const { MockLanguageModelV4 } = require("ai/test");
const { simulateReadableStream } = require("ai");
const { PAGE_LINE_PREFIX } = require("./pageContext");

const usage = {
  inputTokens: { total: 5, noCache: 5, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};
const finish = (unified) => ({
  type: "finish",
  finishReason: { unified, raw: undefined },
  usage,
});

const textChunks = (text) => [
  { type: "text-start", id: "t1" },
  ...text.match(/.{1,12}/gs).map((delta) => ({ type: "text-delta", id: "t1", delta })),
  { type: "text-end", id: "t1" },
  finish("stop"),
];

// One step with one or more calls: [[toolName, input], ...]
const callChunks = (calls) => [
  ...calls.map(([toolName, input], index) => ({
    type: "tool-call",
    toolCallId: `mock-${toolName}-${Date.now()}-${index}`,
    toolName,
    input: JSON.stringify(input),
  })),
  finish("tool-calls"),
];
const toolChunks = (toolName, input = {}) => callChunks([[toolName, input]]);

const BROWSER_TOOLS = ["open_page", "set_grid_view", "show_chart", "start_tour"];

// A web search as Anthropic's streams it: the provider runs it, so its call,
// result (the page text encrypted) and the sources come in one step
const MOCK_PAGES = [
  { url: "https://example.com/xeqt", title: "XEQT fund facts" },
  { url: "https://example.org/news", title: "Market news" },
];
const searchChunks = (query) => {
  const toolCallId = `srvtoolu_mock_${Date.now()}`;
  return [
    {
      type: "tool-call",
      toolCallId,
      toolName: "web_search",
      input: JSON.stringify({ query }),
      providerExecuted: true,
    },
    {
      type: "tool-result",
      toolCallId,
      toolName: "web_search",
      result: MOCK_PAGES.map((page) => ({
        type: "web_search_result",
        ...page,
        pageAge: null,
        encryptedContent: "mock-encrypted-page-text",
      })),
    },
    ...MOCK_PAGES.map((page, index) => ({
      type: "source",
      sourceType: "url",
      id: `mock-source-${index}`,
      ...page,
    })),
    ...textChunks("Here's what I found."),
  ];
};

const script = (prompt, tools = []) => {
  const last = prompt[prompt.length - 1];
  if (last.role === "tool") {
    const results = last.content.filter((part) => part.type === "tool-result");
    const list = results.find((part) => part.toolName === "list_suggested_transactions");
    if (list?.output?.type === "json")
      return answerSuggested(
        lastText(prompt.filter((message) => message.role === "user")),
        list.output.value,
      );
    const screen = results.find((part) => part.toolName === "read_screen");
    if (screen)
      return textChunks(
        screen.output?.type === "json"
          ? `The screen shows ${screen.output.value.table?.rows.length ?? 0} row(s).`
          : "That did not work.",
      );
    const answers = results
      .filter((part) => part.toolName === "ask_question")
      .flatMap((part) => part.output.value.answers);
    if (answers.length > 0) return textChunks(`You picked ${answers.join(" and ")}.`);
    if (results.some((part) => BROWSER_TOOLS.includes(part.toolName)))
      return textChunks(
        results.every((part) => part.output?.type === "json")
          ? "Here it is."
          : "That did not work.",
      );
    if (results.some((part) => part.toolName === "read_setup_guide"))
      return textChunks("Let's set up your budget.");
    if (results.some((part) => part.toolName === "read_user_guide"))
      return textChunks("The user guide explains it: Got Paid fills your envelopes.");
    const preview = results.find((part) => part.toolName === "preview_net_worth_link");
    if (preview?.output?.type === "json") {
      const call = prompt
        .findLast((message) => message.role === "assistant")
        .content.find((part) => part.toolCallId === preview.toolCallId);
      return toolChunks("link_net_worth_item", {
        summary: `Link to Net Worth, replacing ${preview.output.value.entries.length} entries`,
        ...call.input,
        token: preview.output.value.token,
      });
    }
    const output = results[0]?.output;
    if (results[0]?.toolName === "get_portfolio" && output?.type === "json")
      return textChunks(
        `Yahoo lists ${output.value.splitHints.length} split(s) you haven't entered.`,
      );
    if (output?.type === "execution-denied")
      return textChunks("Okay, I did not change anything.");
    if (output?.type !== "json") return textChunks("The lookup failed.");
    if (!Array.isArray(output.value)) return textChunks("Done, the change was made.");
    const count = output.value.length;
    return textChunks(`The lookup returned ${count} item(s).`);
  }
  const texts = last.content.filter((part) => part.type === "text");
  const pageText = texts.find((part) => part.text.startsWith(PAGE_LINE_PREFIX))?.text;
  const text = texts
    .filter((part) => part.text !== pageText)
    .map((part) => part.text)
    .join(" ");
  const images = last.content.filter((part) => part.type === "file").length;
  if (images > 0) return textChunks(`I see ${images} image(s).`);
  const csvFiles = last.content.filter(
    (part) => part.type === "text" && part.text.startsWith("Attached file "),
  ).length;
  if (csvFiles > 0) return textChunks(`I see ${csvFiles} file(s).`);
  if (/boom/i.test(text)) throw new Error("mock model failure");
  if (/set up my budget/i.test(text)) return toolChunks("read_setup_guide");
  if (/show me how to add an? account/i.test(text))
    return toolChunks("start_tour", { tour: "accounts" });
  if (/what'?s on (my |the )?screen/i.test(text)) return toolChunks("read_screen");
  if (/where am i/i.test(text)) return textChunks(whereFrom(pageText));
  if (/how does got paid work/i.test(text)) return toolChunks("read_user_guide");
  const search = /search the web for (.+)/i.exec(text);
  if (search)
    return tools.some((tool) => tool.name === "web_search")
      ? searchChunks(search[1])
      : textChunks("This model can't search the web.");
  const household = /^remember for the household (.+)/i.exec(text);
  if (household)
    return toolChunks("remember", { kind: "fact", text: household[1], shared: true });
  const note = /^remember (.+)/i.exec(text);
  if (note) return toolChunks("remember", { kind: "preference", text: note[1], shared: false });
  if (/which notes/i.test(text)) return textChunks(notesInPrompt(prompt));
  const addTwo = /add vendors (.+) and (.+)/i.exec(text);
  if (addTwo)
    return callChunks(
      addTwo.slice(1).map((name) => [
        "create_vendor",
        { summary: `Add the vendor ${name}`, vendorName: name },
      ]),
    );
  const add = /add vendor (.+)/i.exec(text);
  if (add)
    return toolChunks("create_vendor", {
      summary: `Add the vendor ${add[1]}`,
      vendorName: add[1],
    });
  if (/import 2 transactions/i.test(text))
    return toolChunks("create_transactions", {
      summary: "Import 2 transactions",
      transactions: [
        { date: "2022-12-19", amount: -12.5, accountID: 1, categoryID: 5, vendorName: "freshmart" },
        { date: "2022-12-19", amount: 100, accountID: 1, categoryID: 1, vendorName: "Imported Vendor", memo: "Refund" },
      ],
    });
  const statement = /import a statement into (\d+)(?: with pending (\d+) at (\S+))?/i.exec(text);
  if (statement)
    return toolChunks("import_transactions", {
      summary: "Import the statement",
      accountID: Number(statement[1]),
      transactions: [
        { date: "2022-12-18", amount: -31.17, categoryID: 5, vendorName: "freshmart" },
        { date: "2022-12-19", amount: -8.83, categoryID: 6, memo: "Statement lunch" },
      ],
      posted: statement[2] && [
        { transactionID: Number(statement[2]), amount: Number(statement[3]) },
      ],
    });
  const accountChange =
    /(?:rename|set) account (\d+) to (.+)/i.exec(text);
  if (accountChange) {
    const [phrase, id, value] = accountChange;
    return toolChunks("update_account", {
      summary: phrase,
      accountID: Number(id),
      ...(/^set/i.test(phrase)
        ? { startingBalance: Number(value) }
        : { accountName: value }),
    });
  }
  const removeAccount = /delete account (\d+)/i.exec(text);
  if (removeAccount)
    return toolChunks("delete_account", {
      summary: `Delete account ${removeAccount[1]}`,
      accountID: Number(removeAccount[1]),
    });
  const outOfNetWorth = /leave account (\d+) out of net worth/i.exec(text);
  if (outOfNetWorth)
    return toolChunks("set_account_in_net_worth", {
      summary: outOfNetWorth[0],
      accountID: Number(outOfNetWorth[1]),
      accountInNetWorth: false,
    });
  // The getting-started tour's request, between two of the seed's envelopes
  const move = /move \$(\d+) from (.+) to (.+)/i.exec(text);
  if (move) {
    const envelopes = ["Rent", "Internet", "Groceries", "Dining Out", "Vacation", "Emergency Fund"];
    return toolChunks("create_envelope_transfer", {
      summary: move[0],
      date: "2022-12-20",
      amount: Number(move[1]),
      fromCategoryID: envelopes.indexOf(move[2]) + 3,
      toCategoryID: envelopes.indexOf(move[3]) + 3,
    });
  }
  const formula = /budget envelope (\d+) with (=.+)/i.exec(text);
  if (formula)
    return toolChunks("update_envelope", {
      summary: `Set the budget to ${formula[2]}`,
      categoryID: Number(formula[1]),
      categoryBudgetFormula: formula[2],
    });
  const split = /split xeqt (\d+) for (\d+)/i.exec(text);
  if (split)
    return toolChunks("create_portfolio_activities", {
      summary: `Split XEQT.TO ${split[1]} for ${split[2]} in the TFSA`,
      activities: [
        {
          portfolioAccountID: 1,
          date: "2022-12-19",
          type: "split",
          securityID: 1,
          splitNew: Number(split[1]),
          splitOld: Number(split[2]),
        },
      ],
    });
  if (/check splits/i.test(text)) return toolChunks("get_portfolio", {});
  const buy = /buy (\d+) xeqt/i.exec(text);
  if (buy)
    return toolChunks("create_portfolio_activities", {
      summary: `Buy ${buy[1]} XEQT.TO in the TFSA`,
      activities: [
        { portfolioAccountID: 1, date: "2022-12-19", type: "buy", securityID: 1, shares: Number(buy[1]), price: 25 },
      ],
    });
  if (/import portfolio trades/i.test(text))
    return toolChunks("create_portfolio_activities", {
      summary: "Import 2 portfolio trades",
      activities: [
        { portfolioAccountID: 2, date: "2022-12-19", type: "sell", securityID: 2, shares: 3, price: 150, memo: "Mock sale" },
        { portfolioAccountID: 2, date: "2022-12-16", type: "buy", securityID: 2, shares: 5, price: 140, memo: "Mock buy" },
      ],
    });
  const removeActivities = /delete activities (\d+) and (\d+)/i.exec(text);
  if (removeActivities)
    return toolChunks("delete_portfolio_activities", {
      summary: `Delete activities ${removeActivities[1]} and ${removeActivities[2]}`,
      activityIDs: removeActivities.slice(1).map(Number),
    });
  if (/show portfolio buys/i.test(text))
    return callChunks([
      ["open_page", { page: "portfolio_activity" }],
      [
        "set_grid_view",
        {
          grid: "portfolio_activity",
          filters: [{ column: "activityType", operator: "is", value: "Buy" }],
        },
      ],
    ]);
  const netWorthLink = /link account (\d+) to net worth item (\d+)/i.exec(text);
  if (netWorthLink)
    return toolChunks("preview_net_worth_link", {
      portfolioAccountID: Number(netWorthLink[1]),
      netWorthCatID: Number(netWorthLink[2]),
    });
  const remove = /delete vendor (\d+)/i.exec(text);
  if (remove)
    return toolChunks("delete_vendor", {
      summary: `Delete vendor ${remove[1]}`,
      vendorID: Number(remove[1]),
    });
  const over = /show transactions over (\d+)/i.exec(text);
  if (over)
    return callChunks([
      ["open_page", { page: "transactions" }],
      [
        "set_grid_view",
        {
          grid: "transactions",
          filters: [{ column: "transactionAmt", operator: ">", value: Number(over[1]) }],
        },
      ],
    ]);
  if (/chart spending by envelope/i.test(text))
    return callChunks([
      ["open_page", { page: "transactions" }],
      [
        "set_grid_view",
        {
          grid: "transactions",
          chart: { type: "column", dimensions: ["categoryID"], values: ["spent"] },
        },
      ],
    ]);
  if (SUGGESTED.some((pattern) => pattern.test(text)))
    return toolChunks("list_suggested_transactions");
  if (/help me pick an envelope/i.test(text))
    return [
      ...textChunks("I found the $54.20 at FreshMart.").slice(0, -1),
      ...toolChunks("ask_question", {
        question: "Which envelope should the $54.20 at FreshMart come from?",
        options: [
          {
            label: "Groceries",
            detail: "Your last 6 FreshMart purchases went here. $212.40 left.",
            recommended: true,
          },
          { label: "Dining Out", detail: "$38.15 left this month." },
          { label: "Split it between the two" },
        ],
      }),
    ];
  if (/help me plan my pay/i.test(text))
    return callChunks([
      [
        "ask_question",
        {
          question: "How often are you paid?",
          options: [{ label: "Every two weeks", recommended: true }, { label: "Twice a month" }, { label: "Monthly" }],
        },
      ],
      [
        "ask_question",
        {
          question: "Some months bring a third paycheque. What should it be?",
          options: [
            { label: "A bonus", detail: "Yours to use however you like." },
            { label: "Part of the budget", detail: "It helps with your bills all year." },
          ],
        },
      ],
      [
        "ask_question",
        {
          question: "Which account does it go into?",
          options: [{ label: "Chequing" }, { label: "Savings" }],
        },
      ],
    ]);
  if (/help me pick some bills/i.test(text))
    return toolChunks("ask_question", {
      question: "Which of these bills should get an envelope of their own?",
      options: [
        { label: "Phone", detail: "$65 a month" },
        { label: "Streaming", detail: "$32 a month, two services" },
        { label: "Car insurance", detail: "$1,140 a year" },
      ],
      multiple: true,
    });
  if (/chart/i.test(text))
    return toolChunks("show_chart", {
      kind: "bar",
      title: "Spending by envelope",
      labels: ["Groceries", "Rent", "Fun"],
      series: [{ name: "Spent", values: [250, 1200, 80] }],
    });
  if (/accounts/i.test(text)) return toolChunks("list_accounts");
  if (/vendors/i.test(text)) return toolChunks("list_vendors");
  return textChunks("I can look up your accounts or vendors.");
};

const [ADD_EXCEPT, SKIP, NEVER, AGAIN] = [
  /add suggested except (\w+)/i,
  /skip suggested (\w+)/i,
  /never suggest (\w+)/i,
  /suggest (\w+) again/i,
];
const SUGGESTED = [ADD_EXCEPT, SKIP, NEVER, AGAIN];

// What to do with the suggested transactions the panel listed
const answerSuggested = (text, { suggestions, skipped }) => {
  const [except, skip, never, again] = SUGGESTED.map((pattern) => pattern.exec(text)?.[1]);
  const named = (list, name) =>
    list.filter((one) => one.name.toLowerCase().includes(name.toLowerCase()));
  if (except)
    return toolChunks("create_transactions", {
      summary: `Add the suggested transactions except ${except}`,
      transactions: suggestions
        .filter((one) => !named(suggestions, except).includes(one))
        .map((one) => one.transaction),
    });
  if (again)
    return toolChunks("restore_suggested_transactions", {
      summary: `Suggest ${again} again`,
      suggestions: named(skipped, again).map(({ suggestionKey, date }) => ({ suggestionKey, date })),
    });
  return toolChunks("skip_suggested_transactions", {
    summary: `Leave out ${skip ?? never}`,
    suggestions: named(suggestions, skip ?? never).map(({ suggestionKey, name, transaction }) => ({
      suggestionKey,
      name,
      date: never ? null : transaction.date,
    })),
  });
};

// The page line in short: "You're on transactions, beside the page."
const whereFrom = (line) => {
  if (!line) return "I don't know which page you're on.";
  const name = /open_page name "(\w+)"/.exec(line)?.[1] ?? "a page I can't open";
  const layout = /covers the whole screen/.test(line)
    ? "with the chat covering the page"
    : /as cards/.test(line)
      ? "beside the page, which shows cards"
      : "beside the page";
  return `You're on ${name}, ${layout}.`;
};

// Who the system prompt says is talking, and its memory notes' lines
const notesInPrompt = (prompt) => {
  const system = prompt.find((message) => message.role === "system")?.content ?? "";
  const speaker = /You're talking with (.+?)\.(?=\s|$)/.exec(system)?.[1];
  const notes = system.match(/^- \[\d+\] .+$/gm)?.map((line) => line.slice(2)) ?? [];
  return `Talking with ${speaker}. Notes: ${notes.length > 0 ? notes.join(" | ") : "none"}`;
};

// The text of the newest message of a prompt
const lastText = (prompt) =>
  prompt[prompt.length - 1].content
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join(" ");

const MOCK_SUMMARY = "Mock summary of the conversation.";

const createMockModel = () =>
  new MockLanguageModelV4({
    // generateText (the conversation summary) takes this path
    doGenerate: async ({ prompt }) => ({
      content: [
        {
          type: "text",
          text: lastText(prompt).startsWith("Summarize the conversation below")
            ? MOCK_SUMMARY
            : "I can look up your accounts or vendors.",
        },
      ],
      finishReason: { unified: "stop", raw: undefined },
      usage,
      warnings: [],
    }),
    doStream: async ({ prompt, tools }) => ({
      stream: simulateReadableStream({ chunks: script(prompt, tools), chunkDelayInMs: null }),
    }),
  });

module.exports = { createMockModel };
