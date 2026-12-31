// start_tour's list of tours must match the checklist's steps (the frontend's
// gettingStartedSteps.js); skipped where eb-frontend isn't (the backend's image).
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");
const tools = require("../Assistant/tools");

const STEPS_FILE = path.join(
  __dirname,
  "../../eb-frontend/src/Components/GettingStarted/gettingStartedSteps.js",
);

test(
  "start_tour takes every step of the getting-started checklist but the assistant's own",
  { skip: !fs.existsSync(STEPS_FILE) && "eb-frontend isn't here" },
  () => {
    const ids = [...fs.readFileSync(STEPS_FILE, "utf8").matchAll(/^\s*(?:\{ )?id: "(\w+)"/gm)].map((match) => match[1]);
    assert.equal(ids.length, 12);
    const tool = tools.find((one) => one.name === "start_tour");
    assert.deepEqual(
      [...tool.input.shape.tour.options].sort(),
      ids.filter((id) => id !== "assistant").sort(),
    );
    assert.ok(tool.browser && tool.readOnly);
  },
);
