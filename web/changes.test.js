// What the page says about a round of the wizard, and how it takes one back, on the built file that the browser gets.
import assert from "node:assert/strict";
import { test } from "node:test";
import { back, changes, names, there } from "../src/arrokothi/service/page/changes.js";

const blueprint = "agent-1";
const call = (name, args) => ({ function: `blueprint.${name}`, arguments: { blueprint, ...args } });
const [OLD, NEW] = ["We repair bicycles. A check-up costs 45 euros.", "We repair bicycles. A check-up costs 50 euros."];
const PRICE = { question: "What does it cost?", answer: "45 euros.", exact: false };
const USE = { version: "2", fixed: { to: "shop@example.test" }, approver: "business-owner", at_most: 2, label: "Your request" };

test("a person reads what is new and what is gone, part by part", () => {
  const several = [
    call("rename", { name: "Bicycles", replaces: "New agent" }),
    call("set_instructions", { text: NEW, replaces: OLD }),
    call("set_opening", {
      greeting: "Hello!", questions: ["Where are you?", { ...PRICE, answer: "50 euros.", exact: true }],
      replaces: { greeting: "Hello!", questions: ["Where are you?", PRICE] },
    }),
    call("set_fields", {
      fields: [{ name: "Name", type: "text", required: true }, { name: "Guests", type: "number", required: false, hint: "with children" }],
      replaces: [{ name: "Name", type: "text", required: true }, { name: "Age", type: "yes_no", required: true }],
    }),
    call("add_tool", { tool: "send_email", ...USE, at_most: 1, replaces: USE }),
    call("remove_tool", { tool: "send_fax", replaces: USE }),
  ];
  assert.deepEqual(changes(several, ["A check-up costs 50 euros."], ["A check-up costs 45 euros."]), [
    { what: "Name", now: ["Bicycles"], gone: ["New agent"] },
    { what: "What it is told", now: ["A check-up costs 50 euros."], gone: ["A check-up costs 45 euros."] },
    { what: "Questions to click", now: ["What does it cost? → 50 euros. (word for word)"], gone: ["What does it cost? → 45 euros."] },
    { what: "What it asks for", now: ["Guests: a number, not required, with children"], gone: ["Age: yes or no"] },
    { what: "Tool: send email", now: ["At most once in one conversation"], gone: ["At most 2 times in one conversation"] },
    { what: "Tool: send fax", now: [], gone: ["The agent can use it"] },
  ]);
  assert.deepEqual(several.map(names), [
    "Name", "What it is told", "Greeting, Questions to click", "What it asks for", "Tool: send email", "Tool: send fax",
  ]);
});

test("what comes into an empty agent is new as a whole", () => {
  assert.deepEqual(changes([
    call("set_instructions", { text: OLD, replaces: "" }),
    call("set_opening", { greeting: "Hello!", questions: [], replaces: { greeting: "", questions: [] } }),
    call("add_tool", { tool: "send_email", ...USE, approver: "visitor", label: null, replaces: null }),
  ], [], []), [
    { what: "What it is told", now: [OLD], gone: [] },
    { what: "Greeting", now: ["Hello!"], gone: [] },
    {
      what: "Tool: send email", gone: [],
      now: ["to: shop@example.test", "Who says yes each time: the visitor, in the chat", "At most 2 times in one conversation"],
    },
  ]);
});

test("each change can be taken back, and names what it takes away", () => {
  const opening = { greeting: "Hello!", questions: [PRICE] };
  const before = { greeting: "", questions: ["Why?"] };
  const field = { name: "Name", type: "text", required: true };
  const agent = {
    name: "Bicycles", draft: { instructions: NEW, opening, fields: [field], tools: [{ name: "send_email", ...USE }] },
  };
  const { approver, ...alone } = USE; // it needs nobody's yes
  for (const [made, undone] of [
    [call("rename", { name: "Bicycles", replaces: "Shop" }), call("rename", { name: "Shop", replaces: "Bicycles" })],
    [call("set_instructions", { text: NEW, replaces: OLD }), call("set_instructions", { text: OLD, replaces: NEW })],
    [call("set_opening", { ...opening, replaces: before }), call("set_opening", { ...before, replaces: opening })],
    [call("set_fields", { fields: [field], replaces: [] }), call("set_fields", { fields: [], replaces: [field] })],
    [
      call("add_tool", { tool: "send_email", ...USE, replaces: null }),
      call("remove_tool", { tool: "send_email", replaces: agent.draft.tools[0] }),
    ],
    [
      call("add_tool", { tool: "send_email", ...USE, replaces: { name: "send_email", ...alone } }),
      call("add_tool", { tool: "send_email", ...USE, approver: "nobody", replaces: agent.draft.tools[0] }),
    ],
  ]) {
    assert.deepEqual(back(made, there(agent, made)), undone);
  }
  const removed = call("remove_tool", { tool: "send_fax", replaces: { name: "send_fax", version: "1" } });
  assert.deepEqual(back(removed, there(agent, removed)), call("add_tool", {
    tool: "send_fax", version: "1", fixed: {}, approver: "nobody", at_most: null, label: null, replaces: null,
  }));
});
