// What the page says about a round of the wizard, how it takes one back, and what it says before somebody publishes, on
// the built file that the browser gets.
import assert from "node:assert/strict";
import { test } from "node:test";
import { isDeepStrictEqual as same } from "node:util";
import { back, changes, names, since, there } from "../src/arrokothi/service/page/changes.js";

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

const DRAFT = {
  fields: [{ name: "Name", type: "text", required: true }], instructions: `${OLD}\n\nWe close on Sundays.`,
  model: { name: "small-model", max_tokens: 4096, effort: "medium" }, opening: { greeting: "Hello!", questions: ["Where are you?", PRICE] },
  spending_cap_usd: "0.10", tools: [{ name: "send_email", ...USE }, { name: "note", version: "1" }],
};
/** What the program answers about two drafts, in its own order. Without the first one, `before` is null everywhere. */
const differences = (before, after) => Object.keys(after).filter((part) => !same(before?.[part], after[part]))
  .map((part) => ({ part, before: before?.[part] ?? null, after: after[part] }));

test("before the first version, a person reads everything that is in it", () => {
  assert.deepEqual(since(differences(null, DRAFT)), [
    { what: "What it is told", now: [DRAFT.instructions], gone: [] }, // as it was written, with its line breaks
    { what: "Greeting", now: ["Hello!"], gone: [] },
    { what: "Questions to click", now: ["Where are you?", "What does it cost? → 45 euros."], gone: [] },
    { what: "What it asks for", now: ["Name"], gone: [] },
    {
      what: "Tool: send email", gone: [],
      now: [
        "to: shop@example.test", "Who says yes each time: the business owner, in the inbox", "At most 2 times in one conversation",
        "Its title for the visitor: Your request",
      ],
    },
    { what: "Tool: note", now: ["Who says yes each time: nobody", "As often as the agent wants"], gone: [] },
    { what: "Model", now: ["small-model", "How long it may think: longer", "The longest answer: 4096 tokens"], gone: [] },
    { what: "Spending cap", now: ["$0.10 for one conversation"], gone: [] },
  ]);
  const blank = { fields: [], instructions: "", opening: { greeting: "", questions: [] }, tools: [] };
  assert.deepEqual(since(differences(null, blank)), []);
});

test("before a later version, a person reads the old and the new words of all that is different", () => {
  const { to, ...rest } = USE.fixed;
  const after = {
    fields: [], instructions: `${NEW}\n\nWe close on Sundays. We also rent out bicycles.`, model: { ...DRAFT.model, effort: "high" },
    opening: { greeting: "Hello!", questions: ["Where are you?", { ...PRICE, answer: "50 euros." }] }, spending_cap_usd: "0.20",
    tools: [{ name: "send_email", version: "3", fixed: rest, approver: "nobody", at_most: null, label: USE.label }],
  };
  const words = { part: "program", before: "You are here. You knew nothing.", after: "You are here. You know nothing." };
  assert.deepEqual(since([words, ...differences(DRAFT, after)]), [
    { what: "What it is told", now: ["A check-up costs 50 euros.", "We also rent out bicycles."], gone: ["A check-up costs 45 euros."] },
    { what: "Questions to click", now: ["What does it cost? → 50 euros."], gone: ["What does it cost? → 45 euros."] },
    { what: "What it asks for", now: [], gone: ["Name"] },
    {
      what: "Tool: send email",
      now: ["Version 3", "to: the agent writes it", "Who says yes each time: nobody", "As often as the agent wants"],
      gone: ["Version 2", "to: shop@example.test", "Who says yes each time: the business owner, in the inbox", "At most 2 times in one conversation"],
    },
    { what: "Tool: note", now: [], gone: ["The agent can use it"] },
    { what: "Model", now: ["How long it may think: longest"], gone: ["How long it may think: longer"] },
    { what: "Spending cap", now: ["$0.20 for one conversation"], gone: ["$0.10 for one conversation"] },
    { what: "What ArrokothI tells every agent", now: ["You know nothing."], gone: ["You knew nothing."] },
  ]);
  const [added] = since(differences(after, { ...after, tools: DRAFT.tools })).filter((each) => each.what === "Tool: send email");
  assert.deepEqual([added.gone[1], added.now[1]], ["to: the agent writes it", "to: shop@example.test"]);
  assert.deepEqual(since(differences(DRAFT, { ...DRAFT, instructions: "" }))[0].gone.length, 3);
});

test("nothing is different without a word about it", () => {
  const [one, two] = DRAFT.opening.questions;
  const moved = since(differences(DRAFT, { ...DRAFT, opening: { greeting: "Hello!", questions: [two, one] } }));
  const lines = ["Where are you?", "What does it cost? → 45 euros."];
  assert.deepEqual(moved, [{ what: "Questions to click", now: lines.toReversed(), gone: lines }]);
  const unseen = "The words are the same. Something else is different, such as a line break.";
  assert.deepEqual(since(differences(DRAFT, { ...DRAFT, instructions: `${OLD} We close on Sundays.`, tools: DRAFT.tools.toReversed() })), [
    { what: "What it is told", now: [unseen], gone: [] }, { what: "Tool: send email", now: [unseen], gone: [] },
  ]);
  // A part that a later program has, and for which nobody has written words yet, comes last.
  assert.deepEqual(since([{ part: "guardrails", before: null, after: ["polite"] }, { part: "skills", before: ["a"], after: ["b"] },
    { part: "fields", before: [], after: DRAFT.fields }]), [
    { what: "What it asks for", now: ["Name"], gone: [] }, { what: "guardrails", now: ['["polite"]'], gone: [] },
    { what: "skills", now: ['["b"]'], gone: ['["a"]'] },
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
