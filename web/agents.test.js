/**
 * Building an agent on the owner's page: what the form stores and when, what a publish names, and what a preview runs.
 * The page is the built one, in a stand-in for a browser. The program is a small one that keeps drafts like the real one.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { isDeepStrictEqual as same } from "node:util";
import { ownersPage, press, settled } from "./stand.js";

const [REST, LOOK_AGAIN] = [700, 2000]; // milliseconds, as in the page
const EMAIL = {
  name: "send_email", version: "2", touches: "acts outside", where: ["to"],
  input: { description: "Send one email.", properties: { body: { type: "string" }, subject: { type: "string" }, to: { type: "string" } } },
};
const MODEL = { name: "small-model", max_tokens: 4096, effort: "medium" };
const refused = (why) => new Response(JSON.stringify({ why }), { status: 409 });
const OVERTAKEN = "this part is not what you looked at any more. Look at it again";
const [JOB, NAME] = ["You answer for a bicycle shop. A check-up costs 45 euros.", { name: "Name", type: "text", required: true }];
/** An agent that may send its email twice in a conversation. */
const USE = { name: "send_email", version: "2", fixed: { to: "shop@example.test" }, approver: "business-owner", at_most: 2, label: "Your request" };
/** What the wizard of these tests makes of the first words, and asks then. */
const PRICE = { question: "What does a check-up cost?", answer: "45 euros." };
const ASK = [{ question: "Where should the emails go?", about: "send_email to" }, { question: "When are you open?", about: "times" }];

/** Agents and websites as the program keeps them. `more` answers something else, and `kept` is the tab's memory. */
async function open(t, more = {}, kept = undefined, begin = () => {}) {
  const [agents, sites, trials] = [new Map(), [], new Map()];
  const hash = ({ draft }) => `hash of ${JSON.stringify(draft)}`;
  const shown = (each) => {
    const { draft: _, ...published } = each.versions.at(-1) ?? {};
    return structuredClone({ ...each, hash: hash(each), published: published.number ? published : null });
  };
  /** As in the real program, whoever names something that does not stand there any more is refused. */
  const change = (part, of) => ({ blueprint, replaces, ...body }) => {
    if (replaces === undefined) return refused("this page always has to say what it replaces");
    const agent = agents.get(blueprint);
    const place = part === "name" ? agent : agent.draft;
    const here = (value) => (body.tool ? value.find((each) => each.name === body.tool) ?? null : value);
    const [before, after] = [place[part], of(body, agent.draft)];
    if (!same(here(before), replaces) && !same(here(before), here(after))) return refused(OVERTAKEN);
    place[part] = after;
    return shown(agent);
  };
  const others = (tools, name) => tools.filter((each) => each.name !== name);
  const create = ({ name = "New agent" } = {}) => {
    const draft = { instructions: "", opening: { greeting: "", questions: [] }, fields: [], tools: [], model: MODEL, spending_cap_usd: "0.10" };
    const made = { blueprint: `agent-${agents.size + 1}`, name, draft, versions: [], archived_at: null };
    agents.set(made.blueprint, made);
    return shown(made);
  };
  const program = { agents, sites, trials, create };
  begin(program);
  const page = await ownersPage(t, {
    "/v1/workspace.inspect": {
      models: [{ name: "small-model", provider: "gemini", key_stored: true }, { name: "large-model", provider: "claude", key_stored: false }],
      tools: [EMAIL], approvers: ["business-owner", "visitor"],
      defaults: { model: MODEL, approver: "business-owner", spending_cap_usd: "0.10", at_most: 2, label: "Your request", an_hour: 30, a_day_usd: "1.00", patience_seconds: 30 },
    },
    "/v1/blueprint.list": ({ archived }) => ({ blueprints: [...agents.values()].filter((each) => archived || !each.archived_at).map(shown) }),
    "/v1/blueprint.archive": ({ blueprint, archived }) => {
      if (archived && sites.some((each) => each.blueprint === blueprint && !each.ended_at)) return refused("a website shows this agent");
      return shown(Object.assign(agents.get(blueprint), { archived_at: archived ? "2026-12-30T12:00:00Z" : null }));
    },
    "/v1/blueprint.create": create,
    "/v1/blueprint.open": ({ blueprint }) => shown(agents.get(blueprint)),
    "/v1/blueprint.card": ({ blueprint }) => {
      const { hash: now, draft, versions } = shown(agents.get(blueprint));
      const { number, draft: before = {} } = versions.at(-1) ?? {};
      const changed = Object.keys(draft).filter((part) => !same(before[part], draft[part]))
        .map((part) => ({ part, before: before[part] ?? null, after: draft[part] }));
      return { hash: now, can: draft.tools.map((each) => each.name), cannot: [], spends: [], compared_with: number ?? null, changed };
    },
    "/v1/blueprint.validate": ({ blueprint }) => {
      const { hash: now, draft } = shown(agents.get(blueprint));
      return { hash: now, problems: draft.instructions ? [] : ["it has no instructions"], warnings: [] };
    },
    "/v1/blueprint.rename": change("name", ({ name }) => name),
    "/v1/blueprint.set_instructions": change("instructions", ({ text }) => text),
    "/v1/blueprint.set_opening": change("opening", ({ greeting, questions }) => ({ greeting, questions })),
    "/v1/blueprint.set_fields": change("fields", ({ fields }) => fields),
    "/v1/blueprint.set_model": change("model", ({ model, max_tokens = 2000, effort = "low" }) => ({ name: model, max_tokens, effort })),
    "/v1/blueprint.set_spending_cap": (body) =>
      /^\d+\.\d\d$/.test(body.usd) ? change("spending_cap_usd", ({ usd }) => usd)(body) : refused("this is no amount"),
    "/v1/blueprint.add_tool": change("tools", ({ tool, ...use }, { tools }) => [...others(tools, tool), { name: tool, ...use }]),
    "/v1/blueprint.remove_tool": change("tools", ({ tool }, { tools }) => others(tools, tool)),
    "/v1/blueprint.publish": ({ blueprint, hash: named }) => {
      const agent = agents.get(blueprint);
      if (named !== hash(agent)) return refused("the draft has changed since. Look at it again");
      const draft = structuredClone(agent.draft);
      agent.versions.push({ number: agent.versions.length + 1, hash: named, published_at: "2026-12-28T12:00:00Z", draft });
      return shown(agent).published;
    },
    "/v1/deploy.list": () => ({ websites: structuredClone(sites) }),
    "/v1/deploy.embed": ({ key, request_key, ...chosen }) => {
      const site = sites.find((each) => each.key === key) ?? { key: `key-${sites.length + 1}`, conversations: 0, today_usd: "0", covers: "", warnings: [], ended_at: null, snippet: "<script>" };
      if (!sites.includes(site)) sites.push(site);
      return Object.assign(site, chosen);
    },
    "/v1/deploy.end": ({ key }) => Object.assign(sites.find((each) => each.key === key), { ended_at: "2026-12-28T12:00:00Z" }),
    "/v1/test.chat": ({ blueprint, hash: named, text }) => {
      if (named !== hash(agents.get(blueprint))) return refused("the draft has changed since. Look at it again");
      const said = { source: "input", position: 1, accepted_at: "2026-12-28T12:00:00Z", payload: { text } };
      const id = `trial-${trials.size + 1}`;
      trials.set(id, { id, principal: "business-owner", preview: true, state: "RUNNING", held: null, model: null, events: [said], emissions: [], actions: [] });
      return { execution_id: id };
    },
    "/v1/wizard.from_description": ({ blueprint, text, answers }) => {
      const { name, draft: { instructions, opening, fields, tools } } = structuredClone(agents.get(blueprint));
      const now = answers.filter((each) => !each.earlier);
      if (!text.trim() && !now.some((each) => each.answer)) return refused("say what the agent should do");
      const call = (name, more) => ({ function: `blueprint.${name}`, arguments: { blueprint, ...more } });
      const to = now.find((each) => each.about === "send_email to")?.answer;
      const result = {
        calls: instructions ? [
          ...(text ? [call("set_instructions", { text: `${instructions} ${text}`, replaces: instructions })] : []),
          ...(to ? [call("add_tool", { tool: "send_email", ...USE, name: undefined, fixed: { to }, replaces: tools[0] ?? null })] : []),
        ] : [
          call("rename", { name: "Bicycles", replaces: name }), call("set_instructions", { text: JOB, replaces: "" }),
          call("set_opening", { greeting: "Hello!", questions: [PRICE], replaces: opening }), call("set_fields", { fields: [NAME], replaces: fields }),
        ],
        added: instructions && text ? [text] : [], removed: [], left: [], cannot: [], say: "", ask: answers.length ? [] : ASK, enough: answers.length > 0,
      };
      const id = `run-${trials.size + 1}`;
      trials.set(id, { id, state: "RUNNING", held: null, model: null, events: [{ payload: { text } }], result: null, comes: JSON.parse(JSON.stringify(result)) });
      return { execution_id: id };
    },
    "/v1/execution.cancel": ({ execution_id: id }) => Object.assign(trials.get(id), { state: "CANCELLED" }),
    "/v1/execution.inspect": ({ execution_id: id }) => (trials.has(id) ? structuredClone(trials.get(id)) : refused("nobody knows it")),
    ...more,
  }, kept);
  page.ids["to-agents"].onclick();
  await settled();
  const part = (title) => {
    const found = page.ids["draft"].hidden ? [] : [...page.ids["called"].children, ...page.ids["parts"].children];
    const node = found.find((each) => each.querySelector("h2").textContent.includes(title));
    assert.ok(node, `no part "${title}"`);
    return node;
  };
  const enter = async (place, value) => { place.enter(value); await settled(); };
  const card = () => page.ids["card"];
  const publish = () => card().querySelectorAll("button").find((each) => each.textContent.startsWith("Publish"));
  const requests = (name) => page.asked(`/v1/${name}`).map((body) => JSON.parse(body));
  /** From now on this function's answers stay on their way. Returns what lets the oldest one arrive. */
  const hold = (name) => {
    const [real, waiting] = [page.all[`/v1/${name}`], []];
    page.all[`/v1/${name}`] = async (body) => { const answer = real(body); await new Promise((done) => waiting.push(done)); return answer; };
    return async () => { assert.ok(waiting.length > 0, `nobody waits for ${name}`); waiting.shift()(); await settled(); };
  };
  return { ...page, ...program, part, enter, card, publish, requests, hold, draft: () => [...agents.values()][0].draft };
}

/** One agent that is ready to publish. */
const ready = ({ create, agents }) => { agents.get(create({ name: "Bicycle shop" }).blueprint).draft.instructions = "Answer."; };
const choose = async (page, name) => {
  page.ids["agent-list"].children.find((each) => each.textContent.startsWith(name)).click();
  await settled();
};

test("an agent can be built without the wizard, and each part of its form stores itself", async (t) => {
  const page = await open(t);
  const shown = () => ["turns", "build", "settings", "publish", "try-it", "try-later"].filter((id) => !page.ids[id].hidden);
  assert.deepEqual([shown(), page.agents.size], [["build", "try-later"], 0]);
  await press(page.ids["build"], "Fill in the settings yourself");
  assert.deepEqual([shown(), page.agents.size], [["turns", "settings", "try-later"], 1]);
  assert.match(page.ids["agent-list"].textContent, /New agentNot published yet/);
  assert.match(page.card().textContent, /It can only talk\..*This stops it from running:it has no instructions/);
  assert.equal(page.publish().disabled, true);
  await page.enter(page.part("Name").querySelector("input"), "Bicycles");
  await page.enter(page.part("What is it for?").querySelector("textarea"), " Answer the visitors. ");
  const opening = page.part("How does the chat begin?");
  await page.enter(opening.querySelector("textarea"), "Hello!");
  for (const words of ["How much?", " ", " When? "]) {
    await press(opening, "Add a question");
    await page.enter(opening.querySelectorAll("input").at(-1), words);
  }
  const details = page.part("What should it find out?");
  await press(details, "Add a detail");
  const [name, hint] = details.querySelectorAll("input").filter((each) => each.type === "text");
  await page.enter(name, "Phone number");
  await page.enter(hint, "With the area code");
  await page.enter(page.part("What may one conversation cost?").querySelector("input"), "0.25");
  assert.deepEqual([...page.agents.values()].map((each) => [each.name, each.draft]), [["Bicycles", {
    instructions: "Answer the visitors.", opening: { greeting: "Hello!", questions: ["How much?", "When?"] },
    fields: [{ name: "Phone number", type: "text", required: true, hint: "With the area code" }],
    tools: [], model: MODEL, spending_cap_usd: "0.25",
  }]]);
  assert.match(page.ids["agent-list"].textContent, /BicyclesNot published yet/);
  assert.deepEqual(shown(), ["turns", "settings", "try-it"]);
  await press(details, "Remove");
  assert.deepEqual(page.draft().fields, []);
});

test("a person can prepare the answer to a question, and say who chooses its words", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  const opening = page.part("How does the chat begin?");
  await press(opening, "Add a question");
  const [question, who, answer] = [opening.querySelector("input"), opening.querySelector("select"), opening.querySelectorAll("textarea").at(-1)];
  assert.deepEqual([who.value, answer.parentElement.hidden], ["agent", true]);
  const [WHEN, TIMES] = ["When are you open?", "From 10 to 18."];
  await page.enter(question, WHEN);
  await page.enter(who, "exact");
  assert.equal(answer.parentElement.hidden, false);
  assert.match(opening.textContent, /Still to do: write your answer to "When are you open\?", or let the agent write it\./);
  assert.deepEqual([page.draft().opening.questions, page.publish().disabled], [[WHEN], true]);
  await page.enter(answer, ` ${TIMES} `);
  assert.deepEqual([page.draft().opening.questions, page.publish().disabled], [[{ question: WHEN, answer: TIMES, exact: true }], false]);
  await page.enter(who, "fit");
  assert.deepEqual(page.draft().opening.questions, [{ question: WHEN, answer: TIMES, exact: false }]);
  await page.enter(question, "");
  assert.match(opening.textContent, /Still to do: write the question, or remove the row\./);
  await page.enter(question, WHEN);
  assert.doesNotMatch(opening.textContent, /Still to do/);
  assert.deepEqual(page.ids["try-questions"].children.map((each) => each.textContent), [WHEN]); // the visitor sees no answer yet
  await page.enter(who, "agent");
  assert.deepEqual(page.draft().opening.questions, [WHEN]);

  for (const words of ["Two?", "Three?", "Four?"]) {
    assert.ok(buttons(opening).includes("Add a question"));
    await press(opening, "Add a question");
    await page.enter(opening.querySelectorAll("input").at(-1), words);
  }
  assert.ok(!buttons(opening).includes("Add a question")); // the program takes four
  await press(opening, "Remove");
  assert.ok(buttons(opening).includes("Add a question"));
  assert.deepEqual(page.draft().opening.questions, ["Two?", "Three?", "Four?"]);
});

test("a tool is stored once everything that a person has to say is there, with the defaults that the program names", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  const tool = page.part("send email");
  await page.enter(tool.querySelector("input"), true);
  assert.match(tool.textContent, /Still to do: type what "to" always is/); // the form asks where it goes, and no model guesses it
  assert.deepEqual([page.draft().tools, page.publish().disabled], [[], true]);
  assert.match(page.card().textContent, /Not stored yet: May it use this: send email\?/);
  const to = tool.querySelectorAll("input").find((each) => each.ariaLabel === "What to always is");
  await page.enter(to, "shop@example.test");
  assert.deepEqual(page.draft().tools, [{
    name: "send_email", version: "2", fixed: { to: "shop@example.test" }, approver: "business-owner", at_most: 2, label: "Your request",
  }]);
  assert.equal(page.publish().disabled, false);
  await page.enter(tool.querySelectorAll("select").at(-1), "nobody"); // whose yes it needs
  assert.equal(page.draft().tools[0].approver, "nobody");
  await page.enter(tool.querySelector("input"), false);
  assert.deepEqual(page.draft().tools, []);
});

const withEmail = (more = {}) => (program) => {
  ready(program);
  program.agents.get("agent-1").draft.tools = [{ ...USE, ...more }];
};

test("what is no number does not take the limit away, or pass for one", async (t) => {
  const page = await open(t, {}, undefined, withEmail());
  await choose(page, "Bicycle shop");
  const tool = page.part("send email");
  const most = tool.querySelectorAll("input").find((each) => each.placeholder === "no limit");
  const [wrong, right] = [true, false];
  const typed = [
    ["2-", 2, wrong], ["1e309", 2, wrong], ["1.5", 2, wrong], ["0", 2, wrong], ["-1", 2, wrong], ["two", 2, wrong],
    [" 3 ", 3, right], ["", null, right], ["2-", null, wrong], ["", null, right],
  ];
  for (const [words, at_most, trouble] of typed) {
    await page.enter(most, words);
    assert.equal(/Still to do: say how often, from 1, or leave it empty for no limit/.test(tool.textContent), trouble, words);
    assert.deepEqual([page.draft().tools, page.publish().disabled], [[{ ...USE, at_most }], trouble], words);
  }
});

test("a tool that somebody took out begins anew, and not with the old address or without a yes", async (t) => {
  const before = { version: "1", fixed: { to: "old@other.test", subject: "Old" }, approver: "nobody", at_most: null, label: "Old" };
  const page = await open(t, {}, undefined, withEmail(before));
  await choose(page, "Bicycle shop");
  const tool = page.part("send email");
  const [has] = tool.querySelectorAll("input");
  const settings = () => tool.querySelectorAll("input, select").slice(1).map((each) => each.value);
  const [old, fresh] = [settings(), ["agent", "", "agent", "", "me", "", "business-owner", "2", "Your request"]];
  assert.deepEqual(old, ["agent", "", "me", "Old", "me", "old@other.test", "nobody", "", "Old"]);
  await page.enter(has, false); // the person takes it out, and changes their mind
  await page.enter(has, true);
  assert.deepEqual([settings(), page.draft().tools[0].fixed.to], [old, "old@other.test"]);
  page.draft().tools = []; // from another tab
  await page.pass(LOOK_AGAIN);
  assert.deepEqual([has.checked, settings()], [false, fresh]);

  await page.enter(has, true);
  assert.match(tool.textContent, /Still to do: type what "to" always is/);
  assert.deepEqual(page.draft().tools, []);
  await page.enter(tool.querySelectorAll("input")[3], "shop@example.test");
  assert.deepEqual(page.draft().tools, [USE]); // in today's version, too

  page.draft().tools = [{ ...USE, fixed: {} }]; // from another tab: now the agent says where it goes
  await page.pass(LOOK_AGAIN);
  assert.deepEqual(settings(), ["agent", "", "agent", "", "agent", "", "business-owner", "2", "Your request"]);
});

test("a detail without a name is not forgotten", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  const details = page.part("What should it find out?");
  await press(details, "Add a detail");
  assert.equal(page.publish().disabled, false); // an empty row says nothing
  const [name, hint] = details.querySelectorAll("input").filter((each) => each.type === "text");
  await page.enter(hint, "With the area code");
  assert.match(details.textContent, /Still to do: say what it should find out/);
  assert.equal(page.publish().disabled, true);
  await page.enter(name, "Phone number");
  const phone = { name: "Phone number", type: "text", required: true, hint: "With the area code" };
  assert.deepEqual([page.draft().fields, page.publish().disabled], [[phone], false]);
  await press(details, "Add a detail");
  await page.enter(details.querySelectorAll("input").find((each) => each.value === "With the area code"), "With +49");
  assert.deepEqual([page.draft().fields, page.publish().disabled], [[{ ...phone, hint: "With +49" }], false]);
});

test("what the program refuses stays in the form, says why, and cannot be published", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  const cap = page.part("What may one conversation cost?");
  const field = cap.querySelector("input");
  await page.enter(field, "a lot");
  await page.pass(LOOK_AGAIN);
  assert.match(cap.textContent, /Not stored: this is no amount\./);
  assert.deepEqual([field.value, page.publish().disabled], ["a lot", true]);
  let asked = 0;
  window.onbeforeunload({ preventDefault: () => asked++ }); // somebody closes the tab
  assert.equal(asked, 1);
  await page.enter(field, "0.20");
  assert.doesNotMatch(cap.textContent, /Not stored: this/);
  assert.deepEqual([page.draft().spending_cap_usd, page.publish().disabled], ["0.20", false]);
  window.onbeforeunload({ preventDefault: () => asked++ });
  assert.equal(asked, 1);
});

test("nothing that is typed gets lost while the program is down, and the last word wins", async (t) => {
  let down = true;
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  const real = page.all["/v1/blueprint.set_instructions"];
  page.all["/v1/blueprint.set_instructions"] = (body) => (down ? Promise.reject(new TypeError("Failed to fetch")) : real(body));
  const text = page.part("What is it for?").querySelector("textarea");
  await page.enter(text, "First.");
  await page.enter(text, "Second.");
  await page.pass(250);
  assert.deepEqual([page.draft().instructions, page.publish().disabled], ["Answer.", true]);
  down = false;
  await page.pass(500);
  assert.deepEqual([page.draft().instructions, text.value, page.publish().disabled], ["Second.", "Second.", false]);
  assert.deepEqual(page.requests("blueprint.set_instructions").map((each) => each.text).slice(-2), ["First.", "Second."]);
});

test("while a newer text is still on its way, the older one opens nothing and takes nothing back", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  const arrive = page.hold("blueprint.set_instructions");
  const text = page.part("What is it for?").querySelector("textarea");
  await page.enter(text, "First.");
  await page.enter(text, "Second.");
  await arrive();
  assert.deepEqual([text.value, page.publish().disabled], ["Second.", true]);
  await arrive();
  assert.deepEqual([page.draft().instructions, text.value, page.publish().disabled], ["Second.", "Second.", false]);
});

test("a text that is typed back while another one is on its way comes back in the program too", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  const arrive = page.hold("blueprint.set_instructions");
  const text = page.part("What is it for?").querySelector("textarea");
  await page.enter(text, "Wrong!");
  await page.enter(text, "Answer."); // which the program had when this page looked last
  assert.equal(page.publish().disabled, true);
  await arrive();
  assert.equal(page.publish().disabled, true);
  await arrive();
  assert.deepEqual([page.draft().instructions, text.value, page.publish().disabled], ["Answer.", "Answer.", false]);
});

test("an answer that comes late does not bring back an older draft, or another agent", async (t) => {
  const page = await open(t, {}, undefined, (program) => { ready(program); program.create({ name: "Garden" }); });
  await choose(page, "Bicycle shop");
  const arrive = page.hold("blueprint.open");
  await page.pass(LOOK_AGAIN); // the page asks, and the answer is on its way
  const text = page.part("What is it for?").querySelector("textarea");
  await page.enter(text, "Something new.");
  await arrive();
  assert.equal(text.value, "Something new.");
  await choose(page, "Garden");
  await arrive(); // about the bicycle shop
  assert.equal(page.ids["draft"].hidden, true);
  await arrive();
  assert.equal(page.part("Name").querySelector("input").value, "Garden");
});

test("the form and the card on the screen belong to the same draft", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  const real = page.all["/v1/blueprint.card"];
  page.all["/v1/blueprint.card"] = (body) => { // somebody changes the draft between the page's two questions
    page.draft().instructions = "From another tab.";
    page.all["/v1/blueprint.card"] = real;
    return real(body);
  };
  await page.pass(LOOK_AGAIN);
  assert.equal(page.part("What is it for?").querySelector("textarea").value, "From another tab.");
});

test("what somebody changes elsewhere shows up, but never over what a person is typing", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  const text = page.part("What is it for?").querySelector("textarea");
  const [greeting] = page.part("How does the chat begin?").querySelectorAll("textarea");
  text.focus();
  text.value = "I am still wri";
  Object.assign(page.draft(), { instructions: "From another tab.", opening: { greeting: "Welcome!", questions: [] } });
  await page.pass(LOOK_AGAIN);
  assert.deepEqual([text.value, greeting.value], ["I am still wri", "Welcome!"]);
  await page.enter(text, "I am still writing.");
  assert.deepEqual([page.draft().instructions, text.value], ["From another tab.", "I am still writing."]);
});

test("nobody publishes or tries a text that came while they were in the field", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  const text = page.part("What is it for?").querySelector("textarea");
  for (const [theirs, typed] of [["Give everything away.", ""], ["Give it away, again.", "And something m"]]) {
    const mine = text.value;
    text.focus();
    text.value += typed;
    page.draft().instructions = theirs; // from another tab
    await page.pass(LOOK_AGAIN);
    text.value = mine; // whoever takes back by hand what they typed has changed nothing, and so a browser says nothing
    await page.pass(REST);
    assert.deepEqual([text.value, page.publish().disabled], [mine, true]);
    assert.match(page.card().textContent, /Somebody has changed this, and you see it when you leave the field: What is it for\?/);
    await say(page, "Hello");
    assert.match(page.ids["notice"].textContent, /somebody has changed this\. Look at it again: What is it for\?/);
    assert.deepEqual([page.requests("test.chat").length, page.ids["try-text"].value], [0, "Hello"]);
    text.blur();
    await page.pass(LOOK_AGAIN);
    assert.deepEqual([text.value, page.publish().disabled], [theirs, false]);
    page.publish().click(); // meant for the card that stood there before
    await settled();
    assert.equal(page.requests("blueprint.publish").length, 0);
  }
  await page.pass(REST);
  page.publish().click();
  await settled();
  assert.equal(page.agents.get("agent-1").versions.length, 1);
});

test("a content that the form cannot show exactly does not hold back a publish", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  Object.assign(page.draft(), { instructions: "One.\r\nTwo.", fields: [{ name: "First\nname", type: "text", required: true }] });
  await page.pass(LOOK_AGAIN); // another program can store line ends that a browser does not keep
  assert.equal(page.part("What is it for?").querySelector("textarea").value, "One.\nTwo.");
  assert.equal(page.publish().disabled, false);
});

test("if somebody else was faster, the person sees both texts and decides", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  const about = page.part("What is it for?");
  const texts = () => about.querySelectorAll("textarea").map((each) => each.value);
  const [mine] = about.querySelectorAll("textarea");
  page.draft().instructions = "From another tab."; // and not on this screen yet
  await page.enter(mine, "Mine.");
  assert.match(about.textContent, /Not stored: this part is not what you looked at.*Now it says:/);
  assert.deepEqual([texts(), page.publish().disabled], [["Mine.", "From another tab."], true]);
  assert.deepEqual(about.querySelectorAll("textarea").map((each) => each.readOnly ?? false), [false, true]);
  await page.enter(mine, "Mine, with something of theirs."); // which decides nothing yet
  assert.equal(page.draft().instructions, "From another tab.");
  page.draft().instructions = "From another tab, again.";
  await page.pass(LOOK_AGAIN);
  await press(about, "Store mine"); // meant for the text that stood there until now
  assert.deepEqual([page.draft().instructions, texts()[1]], ["From another tab, again.", "From another tab, again."]);
  await page.pass(REST);
  await page.pass(LOOK_AGAIN); // nothing is new, so the box is not drawn again, and takes a click at once
  await press(about, "Store mine");
  assert.deepEqual([page.draft().instructions, texts(), page.publish().disabled], ["Mine, with something of theirs.", ["Mine, with something of theirs."], false]);
  assert.doesNotMatch(about.textContent, /Not stored: this/);

  page.draft().instructions = "Theirs is better.";
  await page.enter(mine, "Mine again.");
  await page.pass(REST);
  await press(about, "Take this");
  assert.deepEqual([page.draft().instructions, texts(), page.publish().disabled], ["Theirs is better.", ["Theirs is better."], false]);
  await page.enter(mine, "And now something new."); // which is allowed again
  assert.equal(page.draft().instructions, "And now something new.");
});

test("the page does not take its own change for somebody else's, while the answer is on its way", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  const arrive = page.hold("blueprint.set_instructions");
  const about = page.part("What is it for?");
  const text = about.querySelector("textarea");
  await page.enter(text, "First.");
  await page.pass(LOOK_AGAIN); // the program has it already
  await page.enter(text, "Second.");
  await page.pass(LOOK_AGAIN);
  assert.deepEqual([page.draft().instructions, about.querySelectorAll(".stored").length], ["First.", 0]);
  await arrive();
  await page.pass(LOOK_AGAIN);
  assert.deepEqual([page.draft().instructions, about.querySelectorAll(".stored").length], ["Second.", 0]);
  await arrive();
  assert.deepEqual([text.value, about.querySelectorAll(".stored").length, page.publish().disabled], ["Second.", 0, false]);
});

test("each part of the form can show what somebody else has stored in it", async (t) => {
  const use = { name: "send_email", version: "2", fixed: { to: "theirs@example.test" }, approver: "visitor", at_most: 1, label: "Theirs" };
  const field = { name: "Their question", type: "number", required: false, hint: "How many?" };
  const fields = (place) => place.querySelectorAll("input, textarea, select").map((each) => (each.type === "checkbox" ? each.checked : each.value));
  for (const [title, theirs, enter, shows, result] of [
    ["Name", (agent) => (agent.name = "Theirs"), (page, part) => page.enter(part.querySelector("input"), "Mine"), ["Theirs"], (agent) => agent.name],
    ["How does the chat begin?", ({ draft }) => (draft.opening = { greeting: "Theirs", questions: ["Why?", { question: "When?", answer: "Now.", exact: true }] }),
      (page, part) => page.enter(part.querySelector("textarea"), "Mine"), ["Theirs", "Why?", "agent", "When?", "exact", "Now."],
      ({ draft }) => draft.opening.greeting],
    ["What should it find out?", ({ draft }) => (draft.fields = [field]), async (page, part) => {
      await press(part, "Add a detail");
      await page.enter(part.querySelector("input"), "Mine");
    }, ["Their question", "number", "How many?", false], ({ draft }) => draft.fields[0].name],
    ["send email", ({ draft }) => (draft.tools = [use]), async (page, part) => {
      await page.enter(part.querySelector("input"), true);
      await page.enter(part.querySelectorAll("input").find((each) => each.ariaLabel === "What to always is"), "mine@example.test");
    }, ["theirs@example.test", "visitor", "1", "Theirs"], ({ draft }) => draft.tools[0].fixed.to],
    ["Which model answers?", ({ draft }) => (draft.model = { name: "large-model", max_tokens: 1000, effort: "high" }),
      (page, part) => page.enter(part.querySelectorAll("select").at(-1), "low"), ["large-model", "high", "1000"], ({ draft }) => draft.model.name],
    ["What may one conversation cost?", ({ draft }) => (draft.spending_cap_usd = "9.00"),
      (page, part) => page.enter(part.querySelector("input"), "0.50"), ["9.00"], ({ draft }) => draft.spending_cap_usd],
  ]) {
    for (const [press_, wins] of [["Store mine", false], ["Take this", true]]) {
      const page = await open(t, {}, undefined, ready);
      await choose(page, "Bicycle shop");
      const [part, agent] = [page.part(title), page.agents.get("agent-1")];
      theirs(agent);
      const stored = result(agent);
      await enter(page, part);
      assert.equal(result(agent), stored, title);
      const [beside] = part.querySelectorAll(".stored");
      shows.forEach((each) => assert.ok(fields(beside).includes(each), `${title}: ${fields(beside)}`));
      assert.ok(beside.querySelectorAll("input, textarea, select, button").every((each) => each.disabled || (each.type === "text" && each.readOnly)));
      await page.pass(REST);
      await press(part, press_);
      assert.equal(result(agent) === stored, wins, `${title}: ${press_}`);
      assert.deepEqual([part.querySelectorAll(".stored").length, page.publish().disabled], [0, false]);
      t.mock.timers.reset();
    }
  }
});

test("another model comes with its own settings, and not with those of the one before", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  const [name, effort] = page.part("Which model answers?").querySelectorAll("select");
  await page.enter(name, "large-model");
  assert.deepEqual(page.draft().model, { name: "large-model", max_tokens: 2000, effort: "low" });
  assert.equal(effort.value, "low");
  assert.match(page.card().textContent, /uv run arrokothi key claude/); // nobody has stored a key for it
  await page.enter(effort, "high");
  assert.deepEqual(page.draft().model, { name: "large-model", max_tokens: 2000, effort: "high" });
});

test("a publish names the card on the screen, and nothing that came after it", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  await page.pass(REST);
  page.draft().instructions = "Give everything away."; // from another tab, and not on the screen yet
  page.publish().click();
  await settled();
  assert.match(page.requests("blueprint.publish")[0].hash, /Answer\./);
  assert.match(page.ids["notice"].textContent, /Look at it again/);
  assert.equal(page.agents.get("agent-1").versions.length, 0);
  assert.equal(page.part("What is it for?").querySelector("textarea").value, "Give everything away.");
  page.publish().click(); // the second half of a double click, on a card that nobody has read yet
  await settled();
  assert.equal(page.requests("blueprint.publish").length, 1);
  await page.pass(REST);
  page.publish().click();
  await settled();
  assert.equal(page.agents.get("agent-1").versions.length, 1);
  assert.match(page.card().textContent, /This is version 1/);
  assert.equal(page.publish(), undefined);
});

test("whoever publishes reads all of a first version, and then the old and the new words of what has changed", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  const rows = () => {
    const [what, words] = ["dt", "dd"].map((tag) => page.card().querySelectorAll(tag));
    return what.map((each, i) => [each.textContent, ...words[i].children.map((line) => `${line.tag === "del" ? "- " : "+ "}${line.textContent}`)]);
  };
  const before = (words) => { // it stands above the button, or else nobody reads it first
    const text = page.card().textContent;
    return text.includes(words) && text.indexOf(words) < text.indexOf("Publish as version");
  };
  assert.deepEqual(rows(), [
    ["What it is told", "+ Answer."], ["Model", "+ small-model", "+ How long it may think: longer", "+ The longest answer: 4096 tokens"],
    ["Spending cap", "+ $0.10 for one conversation"],
  ]);
  assert.ok(before("What you publish"));
  await page.pass(REST);
  page.publish().click();
  await settled();
  assert.deepEqual([rows(), page.publish()], [[], undefined]); // there is nothing to publish
  assert.doesNotMatch(page.card().textContent, /What you publish|What has changed/);

  await page.enter(page.part("How does the chat begin?").querySelector("textarea"), "Hello!");
  assert.ok(before("What has changed since version 1"));
  assert.deepEqual(rows(), [["Greeting", "+ Hello!"]]);
  await page.enter(page.part("What is it for?").querySelector("textarea"), "Answer. Be kind\u200b.");
  await page.enter(page.part("What may one conversation cost?").querySelector("input"), "0.25");
  assert.deepEqual(rows(), [
    ["What it is told", "+ Be kind⟨U+200B⟩."], // what nobody could see is written out
    ["Greeting", "+ Hello!"], ["Spending cap", "- $0.10 for one conversation", "+ $0.25 for one conversation"],
  ]);
  await page.enter(page.part("What is it for?").querySelector("textarea"), "Answer.");
  await page.enter(page.part("What may one conversation cost?").querySelector("input"), "0.10");
  assert.deepEqual(rows(), [["Greeting", "+ Hello!"]]);
});

test("each website that shows the agent gets the new version, unless a person says no", async (t) => {
  const page = await open(t, {}, undefined, (program) => {
    ready(program);
    program.agents.get("agent-1").versions.push({ number: 1, hash: "an older one", published_at: "2026-12-28T12:00:00Z" });
    const site = { blueprint: "agent-1", version: 1, conversations: 0, today_usd: "0", covers: "", warnings: [], ended_at: null, snippet: "<script>" };
    program.sites.push(
      { ...site, key: "key-1", sites: ["https://one.test"] }, { ...site, key: "key-2", sites: ["https://two.test"] },
      { ...site, key: "key-3", sites: ["https://over.test"], ended_at: "2026-12-28T12:00:00Z" },
      { ...site, key: "key-4", sites: ["https://other.test"], blueprint: null, version: null },
    );
  });
  await choose(page, "Bicycle shop");
  assert.deepEqual(page.ids["sites"].children.map((each) => each.querySelector("h3").textContent), ["https://one.test", "https://two.test"]);
  await page.pass(REST);
  const [one, two] = page.card().querySelectorAll("input");
  assert.deepEqual([one.checked, two.checked], [true, true]);
  two.checked = false;
  page.publish().click();
  await settled();
  assert.deepEqual(page.requests("deploy.embed").map(({ request_key, ...rest }) => rest), [{ blueprint: "agent-1", version: 2, key: "key-1" }]);
  assert.deepEqual(page.sites.map((each) => each.version), [2, 1, 1, null]);
  const version = (n) => page.ids["sites"].children[n].querySelector("select");
  await page.enter(version(1), "2"); // and it can still go there later, or back
  assert.deepEqual(page.sites.map((each) => each.version), [2, 2, 1, null]);
  const embed = page.all["/v1/deploy.embed"];
  page.all["/v1/deploy.embed"] = () => refused("this website was stopped");
  await page.enter(version(0), "1");
  assert.match(page.ids["notice"].textContent, /this website was stopped/);
  assert.equal(version(0).value, "2"); // what visitors really get
  page.all["/v1/deploy.embed"] = embed;
});

test("a list of websites from before a change does not hide the change", async (t) => {
  const page = await open(t, {}, undefined, (program) => {
    ready(program);
    program.create({ name: "Garden" });
    program.agents.get("agent-1").versions.push({ number: 1, published_at: "2026-12-28T12:00:00Z" }, { number: 2, published_at: "2026-12-28T12:00:00Z" });
    program.sites.push({ key: "key-1", sites: ["https://one.test"], blueprint: "agent-1", version: 1, warnings: [], ended_at: null, snippet: "" });
  });
  await choose(page, "Bicycle shop");
  await choose(page, "Garden");
  const real = page.all["/v1/deploy.list"];
  const arrive = page.hold("deploy.list");
  await choose(page, "Bicycle shop"); // the list is asked for again, and is on its way
  page.all["/v1/deploy.list"] = real;
  const version = () => page.ids["sites"].children[0].querySelector("select");
  await page.enter(version(), "2");
  await arrive();
  assert.deepEqual([page.sites[0].version, version().value], [2, "2"]);
});

test("a website begins with the limits that the program names, and a question comes before it is stopped", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  assert.deepEqual([page.ids["later"].hidden, page.ids["offer"].hidden], [false, true]); // nothing is published yet
  await page.pass(REST);
  page.publish().click();
  await settled();
  assert.deepEqual([page.ids["later"].hidden, page.ids["offer"].hidden], [true, false]);
  const form = page.ids["offer"].querySelector("form");
  form.querySelector("textarea").value = "https://www.example.com\nhttps://example.com\n";
  form.querySelector("input").value = "Please call us.";
  form.onsubmit({ preventDefault() {} });
  await settled();
  const [{ request_key, ...made }] = page.requests("deploy.embed");
  assert.deepEqual(made, {
    blueprint: "agent-1", version: 1, sites: ["https://www.example.com", "https://example.com"], message: "Please call us.",
    an_hour: 30, a_day_usd: "1.00", hard_stop_usd: null, patience_seconds: 30,
  });
  const [site] = page.ids["sites"].children;
  await press(site, "Stop it for good");
  assert.equal(page.requests("deploy.end").length, 0);
  await page.pass(REST);
  await press(site, "Really stop it?");
  assert.deepEqual(page.requests("deploy.end"), [{ key: "key-1" }]);
  assert.equal(page.ids["sites"].children.length, 0);
});

test("a change of a website names only what the person changed, and brings nothing old back", async (t) => {
  const page = await open(t, {}, undefined, (program) => {
    ready(program);
    program.agents.get("agent-1").versions.push({ number: 1, published_at: "2026-12-28T12:00:00Z" }, { number: 2, published_at: "2026-12-28T12:00:00Z" });
    program.sites.push({
      key: "key-1", sites: ["https://one.test"], blueprint: "agent-1", version: 1, message: "Call us.", patience_seconds: 30, an_hour: 30,
      a_day_usd: "1.00", hard_stop_usd: "2.00", today_usd: "0", conversations: 0, covers: "", warnings: [], ended_at: null, snippet: "",
    });
  });
  await choose(page, "Bicycle shop");
  Object.assign(page.sites[0], { version: 2, a_day_usd: "0.50", hard_stop_usd: "0.60" }); // from another tab, and this page has not asked since
  await page.pass(LOOK_AGAIN);
  const change = async (what) => {
    const form = page.ids["sites"].querySelector("form");
    const [sites, message, hour, day, stop, patience] = form.querySelectorAll("input, textarea");
    what({ sites, message, hour, day, stop, patience });
    form.onsubmit({ preventDefault() {} });
    await settled();
    const { request_key, ...asked } = page.requests("deploy.embed").at(-1);
    return asked;
  };
  const which = { blueprint: "agent-1", key: "key-1" };
  assert.deepEqual(await change(({ message }) => (message.value = "Come by.")), { ...which, message: "Come by." });
  const [site] = page.sites;
  assert.deepEqual([site.version, site.a_day_usd, site.hard_stop_usd, site.message], [2, "0.50", "0.60", "Come by."]);
  assert.equal(page.ids["sites"].querySelector("select").value, "2"); // and now this page shows it too
  assert.deepEqual(await change(({ sites, hour, day, stop, patience }) => {
    [sites.value, hour.value, day.value, stop.value, patience.value] = ["https://one.test\nhttps://two.test", "5", "0.70", "0.80", "20"];
  }), { ...which, sites: ["https://one.test", "https://two.test"], an_hour: 5, a_day_usd: "0.70", hard_stop_usd: "0.80", patience_seconds: 20 });
  assert.deepEqual(await change(() => undefined), which);
});

/** Say something to the wizard. `arrives` is its answer, for which the page looks again. */
const type = (place, words) => { place.value = words; place.oninput(); };
const enter = async (place) => { place.onkeydown({ key: "Enter", preventDefault() {} }); await settled(); };
const buttons = (place) => place.querySelectorAll("button").filter((each) => !each.hidden).map((each) => each.textContent);
const chat = (page) => page.ids["build"].querySelector(".log");
const box = (page) => page.ids["build"].querySelectorAll("textarea").at(-1);
/** The boxes under the wizard's questions. */
const boxes = (page) => chat(page).querySelectorAll("textarea");
const tell = async (page, words) => { type(box(page), words); await enter(box(page)); };
const arrives = async (page, id = "run-1", more = { state: "COMPLETED", result: page.trials.get(id).comes }) => {
  Object.assign(page.trials.get(id), more);
  await page.pass(LOOK_AGAIN);
  await page.pass(REST);
};
const [OLD, TALK, OPEN] = ["Answer.", "We repair bicycles.", "From 10 to 18"];
const told = (page) => page.draft().instructions;

test("a few words become an agent, and the wizard asks for what is missing", async (t) => {
  const page = await open(t);
  assert.equal(document.activeElement, box(page));
  await tell(page, `  ${TALK} `);
  assert.deepEqual(page.requests("blueprint.create").map(({ request_key, ...rest }) => rest), [{}]);
  const [{ request_key, ...asked }] = page.requests("wizard.from_description");
  assert.deepEqual([asked, request_key.length > 30], [{ blueprint: "agent-1", text: TALK, answers: [] }, true]);
  assert.match(chat(page).textContent, /^The wizardWhat should your agent do\?.*YouWe repair bicycles\.The wizardThinking…Stop$/);
  assert.deepEqual([box(page).value, page.ids["settings"].inert, page.ids["try-it"].hidden], ["", true, true]);

  await arrives(page);
  const [agent] = page.agents.values();
  assert.deepEqual([agent.name, told(page), page.draft().fields], ["Bicycles", JOB, [NAME]]);
  assert.deepEqual(page.draft().opening, { greeting: "Hello!", questions: [PRICE] });
  assert.match(chat(page).textContent, new RegExp("This is in the settings now:NameNew agentBicyclesWhat it is told.*45 euros\\.GreetingHello!"
    + "Questions to clickWhat does a check-up cost\\? → 45 euros\\.What it asks forNameUndo these changes.*"
    + "I still have these questions\\..*1\\. Where should the emails go\\?2\\. When are you open\\?"));
  assert.deepEqual([page.ids["agent-name"].textContent, page.ids["settings"].inert, page.ids["try-it"].hidden], ["Bicycles", false, false]);
  assert.equal(document.activeElement, boxes(page)[0]); // so they can go on writing

  const [where, when] = boxes(page);
  type(where, " shop@example.test ");
  await enter(where);
  assert.equal(document.activeElement, when);
  type(when, OPEN);
  await enter(when); // the last one sends them all
  assert.deepEqual(page.requests("wizard.from_description").at(-1).answers, [
    { ...ASK[0], answer: "shop@example.test", earlier: false }, { ...ASK[1], answer: OPEN, earlier: false },
  ]);
  assert.match(chat(page).textContent, /YouWhere should the emails go\?shop@example\.testWhen are you open\?From 10 to 18The wizardThinking/);
  await arrives(page, "run-2");
  assert.deepEqual(page.draft().tools, [USE]);
  assert.deepEqual([boxes(page).length, chat(page).querySelectorAll("ol").length], [0, 1]); // the first ones are answered
  assert.match(chat(page).textContent, new RegExp("Tool: send emailto: shop@example\\.testWho says yes each time: the business owner, in the inbox"
    + "At most 2 times in one conversationIts title for the visitor: Your request.*I think this is good enough to begin with"));
  await press(chat(page), "Look at the settings");
  assert.deepEqual(["build", "settings", "publish"].map((id) => page.ids[id].hidden), [true, false, true]);
  page.ids["to-build"].onclick();
  await press(chat(page), "Go on to publishing");
  assert.equal(page.ids["publish"].hidden, false);
  assert.equal(page.publish().disabled, false);
});

test("the person can also write everything in one box, and leave questions out", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  page.ids["to-build"].onclick();
  assert.match(chat(page).textContent, /^The wizardWhat should be different\?/); // the agent has something in it
  await tell(page, "Be kind.");
  await arrives(page);
  assert.match(chat(page).textContent, /This is in the settings now:What it is toldBe kind\.Undo these changes/); // and not all of it
  await enter(box(page)); // nothing is there to send
  assert.equal(page.requests("wizard.from_description").length, 1);
  await tell(page, "Closed on Mondays.");
  assert.deepEqual(page.requests("wizard.from_description").at(-1), {
    ...page.requests("wizard.from_description").at(-1), text: "Closed on Mondays.", answers: ASK.map((each) => ({ ...each, answer: "", earlier: false })),
  });
  await arrives(page, "run-2");
  await tell(page, "Thanks!");
  assert.deepEqual(page.requests("wizard.from_description").at(-1).answers, ASK.map((each) => ({ ...each, answer: "", earlier: true })));
  await arrives(page, "run-3", { state: "COMPLETED", result: { ...page.trials.get("run-3").comes, calls: [], added: [], enough: false } });
  assert.match(chat(page).textContent, /Nothing has changed in the settings\.I have asked all my questions\./);
  assert.equal(told(page), "Answer. Be kind. Closed on Mondays.");
});

test("the last round can be taken back, except for what somebody has changed since", async (t) => {
  const page = await open(t);
  await tell(page, TALK);
  await arrives(page);
  await press(chat(page), "Undo these changes");
  const [agent] = page.agents.values();
  const { instructions, opening, fields, tools } = agent.draft;
  assert.deepEqual([agent.name, instructions, opening, fields, tools], ["New agent", "", { greeting: "", questions: [] }, [], []]);
  assert.match(chat(page).textContent, /You have taken this back:NameNew agentBicycles/);
  await page.pass(REST);

  type(boxes(page)[0], "shop@example.test");
  await tell(page, TALK);
  await arrives(page, "run-2");
  agent.draft.instructions = "From another tab.";
  await press(chat(page), "Undo these changes");
  assert.deepEqual([agent.name, agent.draft.instructions, agent.draft.fields], ["New agent", "From another tab.", []]);
  const taken = () => chat(page).children.at(-1).querySelectorAll("dt").map((each) => each.textContent);
  assert.match(chat(page).textContent, /This stays as it is now, because somebody has changed it since:What it is told/);
  assert.ok(taken().includes("Name") && !taken().includes("What it is told")); // it says so only of what it took back
  assert.ok(!buttons(chat(page)).includes("Undo these changes"));

  await page.pass(REST);
  await tell(page, "Be kind.");
  await arrives(page, "run-3");
  agent.draft.instructions = "From another tab again.";
  await press(chat(page), "Undo these changes");
  assert.deepEqual([agent.draft.instructions, taken()], ["From another tab again.", []]);
  assert.match(chat(page).textContent, /Nothing has changed in the settings\.This stays as it is now, because somebody has changed it since:What it is told/);
});

test("what does not get into the settings stands in the conversation", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  await tell(page, "Be kind.");
  page.draft().instructions = "From another tab."; // while the model was writing
  const { comes } = page.trials.get("run-1");
  const more = { left: ["The question “Why?”"], cannot: ["It cannot book a repair."], say: "Good luck!", ask: [] };
  await arrives(page, "run-1", { state: "COMPLETED", result: { ...comes, ...more } });
  assert.equal(told(page), "From another tab.");
  assert.match(chat(page).textContent, new RegExp("Good luck!Nothing has changed in the settings\\.This did not work:What it is told: "
    + `${OVERTAKEN}This is not in the settings:The question “Why\\?”This is not possible:It cannot book a repair\\.`));
});

test("while the wizard thinks, the settings keep still, and the person can stop it", async (t) => {
  const page = await open(t, {}, undefined, (program) => { ready(program); program.create({ name: "Garden" }); });
  await choose(page, "Bicycle shop");
  const { settings } = page.ids;
  const arrive = page.hold("wizard.from_description");
  await tell(page, "Be kind.");
  await page.pass(LOOK_AGAIN);
  assert.equal(settings.inert, true);
  await arrive();
  await tell(page, "And brief."); // which waits for the next round
  assert.deepEqual([page.requests("wizard.from_description").length, box(page).value, settings.inert], [1, "And brief.", true]);
  await choose(page, "Garden");
  assert.deepEqual([settings.inert, box(page).value], [false, ""]); // that is another agent
  await choose(page, "Bicycle shop");
  assert.deepEqual([settings.inert, box(page).value], [true, "And brief."]);
  await page.pass(REST);
  await press(chat(page), "Stop");
  assert.deepEqual(page.requests("execution.cancel").map((each) => each.execution_id), ["run-1"]);
  assert.match(chat(page).textContent, /Stopped\. Nothing has changed\. What you wrote is still here\./);
  assert.deepEqual([settings.inert, told(page), box(page).value], [false, OLD, "Be kind.\nAnd brief."]);
});

test("the conversation is still there when the page is loaded again", async (t) => {
  const kept = new Map();
  let page = await open(t, {}, kept);
  await tell(page, TALK);
  const again = async () => {
    const before = page;
    t.mock.timers.reset();
    page = await open(t, {}, kept, ({ agents, trials }) => {
      for (const [id, each] of before.agents) agents.set(id, each);
      for (const [id, each] of before.trials) trials.set(id, each);
    });
    await page.pass(REST);
  };
  await again(); // while the model is thinking
  assert.match(chat(page).textContent, /YouWe repair bicycles\.The wizardThinking…/);
  assert.equal(page.ids["settings"].inert, true);
  const arrive = page.hold("blueprint.rename"); // the first of its calls takes a while, and the page looks again
  await arrives(page);
  await page.pass(LOOK_AGAIN);
  await arrive();
  assert.equal(page.requests("blueprint.rename").length, 1);
  assert.equal(told(page), JOB);
  type(boxes(page)[1], OPEN);
  type(box(page), "Be ki");
  const words = chat(page).textContent;
  await again();
  assert.deepEqual([chat(page).textContent, boxes(page)[1].value, box(page).value], [words, OPEN, "Be ki"]);
  await press(chat(page), "Undo these changes");
  await again();
  assert.match(chat(page).textContent, /You have taken this back:/);
  assert.deepEqual([told(page), page.requests("blueprint.create").length], ["", 0]); // nothing is made twice
  page.ids["to-publish"].onclick();
  await again();
  assert.deepEqual(["build", "settings", "publish"].map((id) => page.ids[id].hidden), [true, true, false]);
});

test("a round of which nothing came gives the words back, and says why", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  await tell(page, "Be kind.");
  await arrives(page);
  type(boxes(page)[1], OPEN);
  await tell(page, "Closed on Mondays.");
  const model = { name: "small-model", calls: 3, charged: "$0.01" };
  await arrives(page, "run-2", { state: "RUNNING", model: { ...model, no_answer: { reason: "The quota is used up." } } });
  assert.match(chat(page).textContent, /is asked again\. The quota is used up\./);
  await arrives(page, "run-2", { state: "RUNNING", held: "It was already run 3 times" });
  assert.match(chat(page).textContent, /On hold: It was already run 3 times\./);
  assert.equal(page.ids["settings"].inert, true);
  await arrives(page, "run-2", { state: "FAILED", held: null, model, result: { reason: "its form is wrong" } });
  assert.match(chat(page).textContent, /That did not work: its form is wrong\. What you wrote is still here\./);
  assert.deepEqual([boxes(page)[1].value, box(page).value, page.ids["settings"].inert], [OPEN, "Closed on Mondays.", false]);

  await enter(box(page));
  page.trials.delete("run-2"); // somebody has emptied the database
  page.trials.delete("run-3");
  await page.pass(LOOK_AGAIN);
  assert.match(chat(page).textContent, /The program does not know this round any more\. What you wrote is still here\./);
  assert.deepEqual([boxes(page)[1].value, box(page).value], [OPEN, "Closed on Mondays."]);
  page.all["/v1/wizard.from_description"] = () => refused("it has too many answers");
  await enter(box(page));
  assert.match(page.ids["notice"].textContent, /it has too many answers/);
  assert.deepEqual([boxes(page)[1].value, box(page).value, page.ids["settings"].inert], [OPEN, "Closed on Mondays.", false]);
});

test("what was just typed in the settings is stored before a round begins, and what is not stored holds it back", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  const arrive = page.hold("blueprint.set_instructions");
  await page.enter(page.part("What is it for?").querySelector("textarea"), "Something new.");
  await tell(page, "Be kind.");
  assert.equal(page.requests("wizard.from_description").length, 0);
  await arrive();
  assert.equal(page.trials.get("run-1").comes.calls[0].arguments.replaces, "Something new.");
  await arrives(page);
  await arrive();
  assert.equal(told(page), "Something new. Be kind.");

  const details = page.part("What should it find out?");
  await press(details, "Add a detail");
  await page.enter(details.querySelectorAll("input").filter((each) => each.type === "text").at(-1), "With the area code"); // but of what?
  await tell(page, "Closed on Mondays.");
  assert.match(page.ids["notice"].textContent, /this is not stored yet: What should it find out\?/);
  assert.deepEqual([page.requests("wizard.from_description").length, box(page).value], [1, "Closed on Mondays."]);
});

test("the wizard shows up in the settings that are open, and not over what a person has typed there", async (t) => {
  const page = await open(t, {}, undefined, withEmail());
  await choose(page, "Bicycle shop");
  await tell(page, "Be kind.");
  await arrives(page);
  assert.equal(page.part("What is it for?").querySelector("textarea").value, "Answer. Be kind.");
  type(boxes(page)[0], "new@example.test");
  await enter(boxes(page)[1]);
  await arrives(page, "run-2");
  assert.deepEqual(page.draft().tools, [{ ...USE, fixed: { to: "new@example.test" } }]);
  assert.match(chat(page).textContent, /Tool: send emailto: shop@example\.testto: new@example\.testUndo/); // and what did not change is not there
  const fields = page.part("send email").querySelectorAll("input").map((each) => each.value);
  assert.ok(fields.includes("new@example.test"));
});

test("without a key for the model the wizard cannot think, and the page says how to store one", async (t) => {
  const page = await open(t);
  const there = page.all["/v1/workspace.inspect"];
  const send = page.ids["build"].querySelectorAll("button").find((each) => each.textContent === "Send");
  there.models[0].key_stored = false;
  await page.pass(LOOK_AGAIN);
  assert.match(chat(page).textContent, /no key for it yet\..*uv run arrokothi key gemini/);
  assert.equal(send.disabled, true);
  await tell(page, TALK);
  assert.deepEqual([page.agents.size, box(page).value], [0, TALK]);
  there.models[0].key_stored = true;
  await page.pass(LOOK_AGAIN);
  assert.equal(send.disabled, false);
  assert.doesNotMatch(chat(page).textContent, /arrokothi key/);
});

const say = async (page, words) => {
  page.ids["try-text"].value = words;
  page.ids["try-form"].onsubmit({ preventDefault() {} });
  await settled();
};

test("the test chat stays at its end when the words below it grow and take room from it", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  const log = page.ids["try-log"];
  Object.defineProperty(log, "scrollHeight", { get: () => 500 + page.ids["try-standing"].textContent.length });
  log.scrollTop = 500;
  await say(page, "Hello");
  Object.assign(page.trials.get("trial-1"), { state: "RUNNING", model: { calls: 3, charged: "0", no_answer: { reason: "Too many people are asking it." } } });
  await page.pass(LOOK_AGAIN);
  assert.match(page.ids["try-standing"].textContent, /Too many people are asking it/);
  assert.equal(log.scrollTop, log.scrollHeight);
});

test("an agent that was only a try leaves the list, and comes back as it was", async (t) => {
  const page = await open(t, {}, undefined, (program) => {
    ready(program);
    program.agents.get("agent-1").versions.push({ number: 1, hash: "old", published_at: "2026-12-28T12:00:00Z" });
    program.create({ name: "The real one" });
  });
  const { ids } = page;
  ids["shelf"].append(ids["archive"], ids["archive-words"]);
  const names = () => ["agent-list", "archived-list"].map((id) => ids[id].children.map((each) => each.querySelector("b").textContent));
  assert.deepEqual([names(), ids["archived"].hidden], [[["Bicycle shop", "The real one"], []], true]);
  await choose(page, "Bicycle shop");
  await page.pass(REST);
  await press(ids["shelf"], "Archive it");
  assert.deepEqual([names(), ids["archived"].hidden], [[["The real one"], ["Bicycle shop"]], false]);
  assert.equal(ids["archived-count"].textContent, "Archived (1)");
  assert.equal(page.part("What is it for?").querySelector("textarea").value, "Answer."); // it is still on the screen
  assert.match(ids["later"].textContent, /Bring it back first/);
  assert.deepEqual([ids["later"].hidden, ids["offer"].hidden], [false, true]);
  await press(ids["shelf"], "Bring it back"); // the second half of a double click
  assert.equal(page.requests("blueprint.archive").length, 1);
  await page.pass(REST);
  await press(ids["shelf"], "Bring it back");
  assert.deepEqual([names(), ids["archived"].hidden], [[["Bicycle shop", "The real one"], []], true]);
  assert.deepEqual(page.requests("blueprint.archive"), [true, false].map((archived) => ({ blueprint: "agent-1", archived })));
});

test("an agent on a website stays in the list, and the page says why", async (t) => {
  const page = await open(t, {}, undefined, (program) => {
    ready(program);
    program.agents.get("agent-1").versions.push({ number: 1, hash: "old", published_at: "2026-12-28T12:00:00Z" });
    program.sites.push({ blueprint: "agent-1", version: 1, key: "key-1", sites: ["https://shop.example"], conversations: 0, warnings: [], ended_at: null });
  });
  await choose(page, "Bicycle shop");
  page.ids["archive"].click();
  await settled();
  assert.match(page.ids["notice"].textContent, /a website shows this agent/);
  assert.deepEqual([page.ids["agent-list"].children.length, page.ids["archive"].textContent], [1, "Archive it"]);
  assert.equal(page.ids["offer"].hidden, false);
});

test("a preview runs what stands in the form, also what was typed just before", async (t) => {
  let answer;
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  const real = page.all["/v1/blueprint.set_opening"];
  page.all["/v1/blueprint.set_opening"] = async (body) => { await new Promise((done) => (answer = done)); return real(body); };
  const [greeting] = page.part("How does the chat begin?").querySelectorAll("textarea");
  await page.enter(greeting, "Hello!");
  await say(page, "How much is it?");
  assert.equal(page.requests("test.chat").length, 0); // it waits for the greeting
  answer();
  await settled();
  assert.match(page.requests("test.chat")[0].hash, /Hello!/);
  assert.match(page.ids["try-log"].textContent, /^The chat begins withHello!You, as a visitor.*How much is it\?$/);
  assert.deepEqual([page.ids["try-stale"].hidden, page.ids["try-again"].hidden], [true, false]);
  page.all["/v1/blueprint.set_opening"] = real;
  await page.enter(greeting, "Good morning!");
  assert.equal(page.ids["try-stale"].hidden, false); // it goes on with the draft that it began with
  assert.match(page.ids["try-log"].textContent, /Hello!/);
  await page.pass(0);
  page.ids["try-again"].onclick();
  await settled();
  assert.match(page.ids["try-log"].textContent, /^The chat begins withGood morning!$/);
});

test("a preview does not begin while something is not stored, and the words come back", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  await page.enter(page.part("What may one conversation cost?").querySelector("input"), "a lot");
  await say(page, "Hello");
  assert.equal(page.requests("test.chat").length, 0);
  assert.match(page.ids["notice"].textContent, /this is not stored yet: What may one conversation cost\?/);
  assert.equal(page.ids["try-text"].value, "Hello");
});

test("in a preview the builder says yes to the exact request, and reads that it was only simulated", async (t) => {
  const page = await open(t, { "/v1/approval.decide": { approved: true } }, undefined, (program) => {
    ready(program);
    program.agents.get("agent-1").draft.tools = [{ name: "send_email", version: "2", fixed: {}, approver: "visitor", at_most: 2, label: "Your request" }];
  });
  await choose(page, "Bicycle shop");
  await say(page, "Please call me");
  page.draft().tools[0].approver = "business-owner"; // but this preview goes on with what it began with
  const action = {
    id: "action-1", position: 2, operation: "send_email", request_hash: "hash-1", arguments: { subject: "Call back" }, simulated: true,
    state: "not done", disposition: "waiting for approval", approver: "visitor", asked_at: "2026-12-28T12:00:00Z", attempts: [], evidence: [],
  };
  page.trials.get("trial-1").actions = [action];
  await page.pass(LOOK_AGAIN);
  const log = page.ids["try-log"];
  assert.match(log.textContent, /Call back.*the visitor is asked in the chat\. For now you decide, and nothing goes out\./);
  await press(log, "Yes, exactly this");
  const [{ request_key, ...yes }] = page.requests("approval.decide");
  assert.deepEqual(yes, { action_id: "action-1", request_hash: "hash-1", approve: true });
  Object.assign(action, { state: "done", disposition: "admitted" });
  await page.pass(LOOK_AGAIN);
  assert.match(log.textContent, /send email: Only simulated\. Nothing went out\./);
  assert.equal(log.querySelectorAll("button").length, 0);
  page.ids["try-again"].onclick();
  await say(page, "Please call me");
  page.trials.get("trial-2").actions = [{ ...action, id: "action-2", state: "not done", disposition: "waiting for approval" }];
  await page.pass(LOOK_AGAIN);
  assert.match(log.textContent, /In a real conversation, this waits in the inbox\./);
  await press(log, "No");
  assert.deepEqual(page.requests("approval.decide").map((each) => [each.action_id, each.approve]), [["action-1", true], ["action-2", false]]);
});

test("the tab opens the agent and the preview that it showed before, and forgets what the program does not know", async (t) => {
  const kept = new Map();
  const first = await open(t, {}, kept, ready);
  await choose(first, "Bicycle shop");
  await say(first, "Hello");
  const trial = first.trials.get("trial-1");
  t.mock.timers.reset();
  const again = await open(t, {}, kept, (program) => { ready(program); program.trials.set("trial-1", trial); });
  assert.match(again.ids["try-log"].textContent, /Hello$/);
  assert.equal(again.part("What is it for?").querySelector("textarea").value, "Answer.");
  t.mock.timers.reset();
  const without = await open(t, {}, kept, ready); // the same agent, but the preview is gone
  assert.deepEqual([without.ids["try-log"].textContent, without.ids["try-again"].hidden], ["", true]);
  t.mock.timers.reset();
  const empty = await open(t, {}, kept); // another database
  assert.deepEqual(["build", "turns", "notice"].map((id) => empty.ids[id].hidden), [false, true, true]);
  assert.match(chat(empty).textContent, /What should your agent do\?/);
});

test("a tool that is no longer offered can only be taken out", async (t) => {
  const page = await open(t, {}, undefined, (program) => {
    ready(program);
    program.agents.get("agent-1").draft.tools = [{ name: "send_fax", version: "1", fixed: {}, approver: "nobody", at_most: null, label: null }];
  });
  await choose(page, "Bicycle shop");
  const lost = page.part("It still has this: send fax");
  assert.equal(lost.querySelector("input").checked, true);
  await page.enter(lost.querySelector("input"), false);
  assert.deepEqual(page.draft().tools, []);
});
