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
  name: "send_email", version: "2", touches: "acts outside",
  input: { description: "Send one email.", properties: { body: { type: "string" }, subject: { type: "string" }, to: { type: "string" } } },
};
const MODEL = { name: "small-model", max_tokens: 4096, effort: "medium" };
const refused = (why) => new Response(JSON.stringify({ why }), { status: 409 });
const OVERTAKEN = "this part is not what you looked at any more. Look at it again";
const [JOB, NAME] = ["You answer for a bicycle shop. A check-up costs 45 euros.", { name: "Name", type: "text", required: true }];

/** Agents and websites as the program keeps them. `more` answers something else, and `kept` is the tab's memory. */
async function open(t, more = {}, kept = undefined, begin = () => {}) {
  const [agents, sites, trials] = [new Map(), [], new Map()];
  const hash = ({ draft }) => `hash of ${JSON.stringify(draft)}`;
  const shown = (each) => structuredClone({ ...each, hash: hash(each), published: each.versions.at(-1) ?? null });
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
  const create = ({ name }) => {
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
      const { hash: now, published, draft } = shown(agents.get(blueprint));
      return { hash: now, can: draft.tools.map((each) => each.name), cannot: [], spends: [], compared_with: published?.number ?? null, new: [], gone: [], changed: [] };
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
      agent.versions.push({ number: agent.versions.length + 1, hash: named, published_at: "2026-12-28T12:00:00Z" });
      return agent.versions.at(-1);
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
      const { instructions, fields, tools } = structuredClone(agents.get(blueprint).draft);
      if (!text.trim() && !(instructions && answers.some((each) => each.answer))) return refused("say what the agent should do");
      const call = (name, more) => ({ function: `blueprint.${name}`, arguments: { blueprint, ...more } });
      const email = call("add_tool", { tool: "send_email", version: "2", at_most: 2, label: "Your request", replaces: null });
      const about = instructions === JOB ? `${JOB} ${text}` : JOB;
      const proposal = {
        calls: [
          call("set_instructions", { text: about, replaces: instructions }), call("set_fields", { fields: [NAME], replaces: fields }),
          ...(tools.length === 0 ? [email] : []),
        ],
        by_hand: ['The detail "Budget": Take it out.'], cannot: ["It cannot book a repair."], missing: [answers.length === 0 ? "When are you open?" : `Question ${trials.size + 1}?`],
        ...(instructions && { added: [about], removed: [instructions] }),
      };
      const id = `run-${trials.size + 1}`;
      trials.set(id, { id, state: "RUNNING", held: null, model: null, events: [{ payload: { text: text.trim() } }], proposal });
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

test("an agent begins with its name, and each part of its form stores itself", async (t) => {
  const page = await open(t);
  const hidden = () => ["name-it", "draft", "parts", "card", "websites", "try-it", "try-later"].filter((id) => page.ids[id].hidden);
  assert.deepEqual(hidden(), ["draft", "try-it"]);
  page.ids["name"].value = "Bicycle shop";
  page.ids["name-it"].onsubmit({ preventDefault() {} });
  await page.pass(0);
  const { wizard } = page.ids;
  assert.deepEqual(hidden(), ["name-it", "parts", "card", "websites", "try-it"]); // there is nothing to see in them yet
  assert.equal(document.activeElement, wizard.querySelector("textarea"));
  await page.pass(REST);
  await press(wizard, "Fill in the form yourself");
  assert.deepEqual([hidden(), wizard.querySelector("details").open], [["name-it", "try-later"], false]);
  assert.equal(document.activeElement, page.part("What is it for?").querySelector("textarea"));
  await page.pass(LOOK_AGAIN);
  assert.deepEqual([hidden(), buttons(wizard)], [["name-it", "try-later"], ["Make a proposal"]]);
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

/** An agent that may send its email twice in a conversation. */
const USE = { name: "send_email", version: "2", fixed: { to: "shop@example.test" }, approver: "business-owner", at_most: 2, label: "Your request" };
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
  page.draft().tools = [];
  await page.pass(LOOK_AGAIN);
  await describe(page); // and so it is with a proposal, which does not say where the emails go
  await arrives(page);
  await press(page.ids["wizard"], "Use all proposals");
  assert.deepEqual([page.draft().tools, settings()], [[], fresh]);
  assert.match(tool.textContent, /Still to do: type what "to" always is/);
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

test("the card says in plain words what has changed since the last version", async (t) => {
  const page = await open(t, {}, undefined, (program) => {
    ready(program);
    program.agents.get("agent-1").versions.push({ number: 1, hash: "an older one", published_at: "2026-12-28T12:00:00Z" });
  });
  const card = page.all["/v1/blueprint.card"];
  page.all["/v1/blueprint.card"] = (body) => ({ ...card(body), changed: [...Object.keys(page.draft()), "program"] });
  await choose(page, "Bicycle shop");
  assert.match(page.card().textContent, new RegExp("Changed since version 1: what it is for, how the chat begins, what it finds out, "
    + "its tools, the model, the spending cap, what ArrokothI tells every agent\\."));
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

/** Describe an agent to the wizard. `arrives` is its answer, for which the page looks again. */
const type = (place, words) => { place.value = words; place.oninput(); };
const box = (page) => page.ids["wizard"].querySelectorAll("textarea").at(-1);
const go = (page) => page.ids["wizard"].querySelectorAll("button").find((each) => ["Make a proposal", "Propose changes"].includes(each.textContent));
const describe = async (page, words = "We repair bicycles.") => {
  type(box(page), words);
  await page.pass(REST); // the block may just have moved, and then a click does not count
  go(page).click();
  await settled();
};
const arrives = async (page, id = "run-1", more = { state: "COMPLETED", result: page.trials.get(id).proposal }) => {
  Object.assign(page.trials.get(id), more);
  await page.pass(LOOK_AGAIN);
  await page.pass(REST);
};
const buttons = (place) => place.querySelectorAll("button").filter((each) => !each.hidden).map((each) => each.textContent);
const ABOUT = "What is it for?";
const [DETAILS, EMPTY] = ["What should it find out?", { instructions: "", fields: [], tools: [] }];
const content = ({ instructions, fields, tools }) => ({ instructions, fields: fields.map((each) => each.name), tools: tools.map((each) => each.name) });

test("a description becomes a proposal in the form, and only what the person uses is stored", async (t) => {
  const page = await open(t, {}, undefined, ({ create }) => create({ name: "Bicycle shop" }));
  await choose(page, "Bicycle shop");
  const { wizard, parts } = page.ids;
  await describe(page);
  const [{ request_key, ...asked }] = page.requests("wizard.from_description");
  assert.deepEqual([asked, request_key.length > 30], [{ blueprint: "agent-1", text: "We repair bicycles.", answers: [] }, true]);
  assert.match(wizard.textContent, /^Describe it, and get a first version.*It is writing a proposal/);
  assert.deepEqual([parts.hidden, page.ids["try-it"].hidden], [true, true]);
  await arrives(page);
  assert.deepEqual([parts.hidden, page.ids["try-it"].hidden], [false, false]);
  const [about, details, tool] = [ABOUT, DETAILS, "send email"].map(page.part);
  assert.deepEqual([about.querySelector("textarea").value, details.querySelector("input").value, tool.querySelector("input").checked], [JOB, "Name", true]);
  assert.match(about.textContent, /This is a proposal, and not stored yet\./);
  assert.match(wizard.textContent, /Change this yourself in the form below:The detail "Budget": Take it out\.What the agent will not do:It cannot book a repair\..*nothing says it yet\..*When are you open\?/);
  const first = wizard.querySelectorAll("p").find((each) => each.textContent.startsWith("First decide about the proposals"));
  assert.deepEqual([go(page).disabled, first.hidden], [true, false]);
  assert.deepEqual([content(page.draft()), page.publish().disabled], [{ ...EMPTY, fields: [], tools: [] }, true]);
  assert.match(page.card().textContent, /Not stored yet: What is it for\?/);

  await press(about, "Use the proposal");
  await press(details, "No");
  assert.deepEqual(content(page.draft()), { ...EMPTY, instructions: JOB });
  assert.deepEqual([details.querySelectorAll("input").length, about.querySelector(".choice").hidden], [0, true]);
  await press(tool, "Use the proposal");
  assert.match(tool.textContent, /Still to do: type what "to" always is/); // no model says where an email goes
  assert.match(wizard.textContent, /Look at this in the form below:May it use this: send email\? Still to do: type what "to"/);
  assert.deepEqual([content(page.draft()).tools, buttons(wizard)], [[], ["Propose changes"]]);
  assert.match(wizard.textContent, /^Say what should be different/);
  assert.deepEqual([go(page).disabled, first.hidden, box(page).value], [false, true, "We repair bicycles."]); // after a "no", they may say it again
  await page.enter(tool.querySelectorAll("input").find((each) => each.ariaLabel === "What to always is"), "shop@example.test");
  assert.deepEqual(page.draft().tools, [{
    name: "send_email", version: "2", fixed: { to: "shop@example.test" }, approver: "business-owner", at_most: 2, label: "Your request",
  }]);
  assert.doesNotMatch(wizard.textContent, /Look at this/);
  assert.deepEqual([page.publish().disabled, parts.inert], [false, false]);
});

test("a person can change a proposal and then use all of them, or none", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  await describe(page);
  await arrives(page);
  const about = page.part(ABOUT);
  const texts = () => about.querySelectorAll("textarea").map((each) => each.value);
  assert.match(about.textContent, /This is new:You answer for a bicycle shop\. A check-up costs 45 euros\.This is taken out:Answer\./);
  assert.deepEqual([texts(), buttons(about)], [[JOB, "Answer."], ["Use the proposal", "Keep it as it is"]]); // both are there
  assert.equal(about.querySelector("details").contains(about.querySelector(".stored")), true); // but nobody has to compare
  about.querySelector("textarea").focus(); // in Safari, a click on a button leaves the cursor in the text
  await press(page.ids["wizard"], "Use none of them");
  assert.deepEqual([texts(), content(page.draft())], [["Answer."], { ...EMPTY, instructions: "Answer." }]);
  assert.deepEqual([page.part("send email").querySelector("input").checked, page.publish().disabled], [false, false]);
  assert.deepEqual([box(page).value, /What you wrote last/.test(page.ids["wizard"].textContent)], ["We repair bicycles.", false]);

  await describe(page);
  await arrives(page, "run-2");
  await page.enter(about.querySelector("textarea"), `${JOB} We are closed on Mondays.`); // which stores nothing yet
  assert.equal(page.draft().instructions, "Answer.");
  await press(page.ids["wizard"], "Use all proposals");
  assert.deepEqual(content(page.draft()), { ...EMPTY, instructions: `${JOB} We are closed on Mondays.`, fields: ["Name"] });
  assert.deepEqual(page.requests("blueprint.set_instructions").map((each) => each.replaces), ["Answer."]);
  assert.equal(box(page).value, ""); // the form has it now
  assert.match(page.ids["wizard"].textContent, /What you wrote lastWe repair bicycles\./);
});

test("the next round reads the answers to the wizard's questions, and nothing is asked twice", async (t) => {
  const page = await open(t, {}, undefined, withEmail());
  await choose(page, "Bicycle shop");
  const { wizard } = page.ids;
  /** The questions on the screen, with what stands in their fields. */
  const asked = () => wizard.querySelectorAll("label").slice(0, -1).map((each) => [each.textContent, each.querySelector("textarea").value]);
  const answers = () => page.requests("wizard.from_description").at(-1).answers.map((each) => [each.question, each.answer]);
  const [FIRST, SECOND, TIMES] = ["When are you open?", "Question 2?", "From 10 to 18"];
  await describe(page);
  await arrives(page);
  assert.deepEqual(asked(), [[FIRST, ""]]);
  type(wizard.querySelector("textarea"), TIMES); // before they decide about the proposals
  await press(wizard, "Use all proposals");
  assert.deepEqual([asked(), box(page).value], [[[FIRST, TIMES]], ""]);

  await describe(page, ""); // now the answer is enough
  assert.deepEqual([answers(), asked(), box(page).parentElement.parentElement.inert], [[[FIRST, TIMES]], [], true]);
  await arrives(page, "run-2", { state: "FAILED", result: { reason: "its form is wrong" } });
  assert.deepEqual(asked(), [[FIRST, TIMES]]);
  page.trials.delete("run-2");
  await describe(page, "Be kind.");
  await arrives(page, "run-2");
  assert.deepEqual(asked(), [[SECOND, ""]]); // the first one has been answered
  await press(wizard, "Use none of them");
  assert.deepEqual([asked(), box(page).value], [[[FIRST, TIMES], [SECOND, ""]], "Be kind."]); // unless they want to say it again
  type(wizard.querySelector("textarea"), "From 9 to 17");

  await describe(page, "Be kind.");
  assert.deepEqual(answers(), [[FIRST, "From 9 to 17"], [SECOND, ""]]);
  await arrives(page, "run-3");
  type(box(page), "Something new");
  await press(wizard, "Use all proposals");
  assert.deepEqual([asked(), box(page).value], [[["Question 3?", ""]], "Something new"]);
  await describe(page, "Be brief.");
  assert.deepEqual(answers(), [[FIRST, ""], [SECOND, ""], ["Question 3?", ""]]); // what the form has now is not said again
  await arrives(page, "run-4", { state: "COMPLETED", result: { calls: [], cannot: [], missing: [], added: [], removed: [] } });
  assert.match(wizard.textContent, /It sees nothing to change in the form\./); // an older program says no more than that
  assert.deepEqual([asked(), box(page).value, go(page).disabled], [[["Question 3?", ""]], "Be brief.", false]);

  await describe(page, "Stop asking for the budget.");
  await arrives(page, "run-5", { state: "COMPLETED", result: { ...page.trials.get("run-5").proposal, calls: [], missing: [] } });
  assert.match(wizard.textContent, /Change this yourself in the form below:The detail "Budget": Take it out\./);
  assert.doesNotMatch(wizard.textContent, /nothing to change/);
  assert.deepEqual([box(page).value, go(page).disabled], ["Stop asking for the budget.", false]);
});

test("if somebody was faster than a proposal, the person sees both, and nothing is replaced unseen", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  await describe(page);
  page.draft().instructions = "From another tab."; // while the model was writing
  await arrives(page);
  const about = page.part(ABOUT);
  assert.match(about.textContent, /Somebody has changed this since it was proposed\..*This is new:.*Now it says:/);
  assert.equal(about.querySelector("details"), null); // now they have to compare
  await press(page.ids["wizard"], "Use all proposals");
  assert.deepEqual(content(page.draft()), { ...EMPTY, instructions: "From another tab.", fields: ["Name"] });
  assert.deepEqual(buttons(page.ids["wizard"]), ["Propose changes"]); // it has none left that nobody has to compare
  page.draft().instructions = "From another tab, again.";
  await page.pass(LOOK_AGAIN);
  assert.deepEqual(about.querySelectorAll("textarea").map((each) => each.value), [JOB, "From another tab, again."]);
  await page.pass(REST);
  await press(about, "Use the proposal");
  assert.equal(page.draft().instructions, JOB);
});

test("while a proposal is on its way, the form keeps still, and the person can stop it", async (t) => {
  const page = await open(t, {}, undefined, (program) => { ready(program); program.create({ name: "Garden" }); });
  await choose(page, "Bicycle shop");
  const { wizard, parts } = page.ids;
  const arrive = page.hold("wizard.from_description");
  await describe(page);
  await page.pass(LOOK_AGAIN);
  assert.equal(parts.inert, true);
  await arrive();
  assert.deepEqual([parts.inert, go(page).disabled], [true, true]);
  go(page).onclick(); // the second half of a double click, before the page has drawn that
  await settled();
  assert.equal(page.requests("wizard.from_description").length, 1);
  await choose(page, "Garden");
  assert.equal(parts.inert, false); // that is another form
  await choose(page, "Bicycle shop");
  assert.equal(parts.inert, true);
  await page.pass(REST);
  await press(wizard, "Stop");
  assert.deepEqual(page.requests("execution.cancel").map((each) => each.execution_id), ["run-1"]);
  assert.match(wizard.textContent, /It was stopped, and nothing has changed\./);
  assert.deepEqual([parts.inert, page.part(ABOUT).querySelector("textarea").value, page.publish().disabled], [false, "Answer.", false]);
});

test("a proposal is still there when the page is loaded again, and what was decided stays decided", async (t) => {
  const kept = new Map();
  const page = await open(t, {}, kept, ready);
  await choose(page, "Bicycle shop");
  await describe(page);
  const again = async () => {
    t.mock.timers.reset();
    const next = await open(t, {}, kept, ({ agents, trials }) => {
      for (const [id, each] of page.agents) agents.set(id, each);
      for (const [id, each] of page.trials) trials.set(id, each);
    });
    await next.pass(REST);
    return next;
  };
  const second = await again(); // while the model is writing
  assert.deepEqual([box(second).value, second.ids["parts"].inert], ["We repair bicycles.", true]);
  await arrives(second);
  type(second.ids["wizard"].querySelector("textarea"), "From 10 to 18");
  await press(second.part(ABOUT), "Use the proposal");
  await press(second.part("send email"), "No");
  const third = await again();
  assert.deepEqual([third.part(ABOUT), third.part(DETAILS), third.part("send email")].map(buttons), [
    [], ["Remove", "Add a detail", "Use the proposal", "No"], [],
  ]);
  assert.deepEqual([content(page.draft()), third.ids["parts"].inert], [{ ...EMPTY, instructions: JOB }, false]);
  assert.equal(third.ids["wizard"].querySelector("textarea").value, "From 10 to 18");
  await press(third.ids["wizard"], "Use all proposals");
  assert.deepEqual(content(page.draft()).fields, ["Name"]);
  const fourth = await again();
  const { wizard } = fourth.ids;
  assert.deepEqual([wizard.querySelector("textarea").value, box(fourth).value, go(fourth).disabled], ["From 10 to 18", "", false]);
  assert.match(wizard.textContent, /What you wrote lastWe repair bicycles\./);
});

test("a proposal that the program does not know any more leaves the words to the next one", async (t) => {
  const kept = new Map();
  const page = await open(t, {}, kept, ready);
  await choose(page, "Bicycle shop");
  await describe(page);
  await arrives(page);
  await press(page.ids["wizard"], "Use none of them");
  type(page.ids["wizard"].querySelector("textarea"), "From 10 to 18");
  await describe(page);
  await arrives(page, "run-2");
  t.mock.timers.reset();
  const again = await open(t, {}, kept, ready); // the runs are gone
  assert.deepEqual([box(again).value, go(again).disabled, buttons(again.part(ABOUT))], ["We repair bicycles.", false, []]);
  await describe(again);
  assert.deepEqual(again.requests("wizard.from_description")[0].answers, [
    { question: "When are you open?", answer: "From 10 to 18" }, { question: "Question 2?", answer: "" },
  ]);
});

test("what a tab remembers from an older version of this page still counts", async (t) => {
  const kept = new Map([["wizard agent-1", JSON.stringify({ text: "We repair bicycles.", run: "run-1", open: [] })]]);
  const page = await open(t, {}, kept, (program) => {
    ready(program);
    const events = [{ payload: { text: "We repair bicycles." } }];
    const result = { calls: [{ function: "blueprint.set_instructions", arguments: { text: "Answer.", replaces: "" } }], cannot: [], missing: ["Where?"] };
    program.trials.set("run-1", { id: "run-1", state: "COMPLETED", held: null, model: null, events, result });
  });
  await choose(page, "Bicycle shop");
  await page.pass(REST);
  assert.deepEqual([box(page).value, buttons(page.ids["wizard"]), buttons(page.part(ABOUT))], ["", ["Propose changes"], []]);
  assert.match(page.ids["wizard"].textContent, /What you wrote lastWe repair bicycles\..*Where\?/);
});

test("the page says why there is no proposal", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  const { wizard, parts } = page.ids;
  await describe(page, " ");
  assert.match(page.ids["notice"].textContent, /say what the agent should do/);
  assert.equal(parts.inert, false);
  const model = { name: "small-model", calls: 3, charged: "$0.01" };
  for (const [id, more, words, still] of [
    ["run-1", { state: "RUNNING", model: { ...model, no_answer: { reason: "The quota is used up." } } }, /is asked again\. The quota is used up\./, true],
    ["run-1", { state: "FAILED", model, result: { reason: "its form is wrong" } }, /There is no proposal: its form is wrongYou can try it again.*small-model, calls: 3/, false],
    ["run-2", { state: "RUNNING", held: "It was already run 3 times" }, /On hold: It was already run 3 times\./, true],
  ]) {
    if (!page.trials.has(id)) await describe(page);
    await arrives(page, id, more);
    assert.match(wizard.textContent, words);
    assert.equal(parts.inert, still);
  }
  page.trials.delete("run-2"); // somebody has emptied the database
  await page.pass(LOOK_AGAIN);
  assert.deepEqual([parts.inert, buttons(wizard)], [false, ["Propose changes"]]);
});

test("what was typed just before is stored first, and what is not stored keeps a proposal away", async (t) => {
  const page = await open(t, {}, undefined, ready);
  await choose(page, "Bicycle shop");
  const text = page.part(ABOUT).querySelector("textarea");
  const arrive = page.hold("blueprint.set_instructions");
  await page.enter(text, "Something new.");
  await describe(page);
  assert.equal(page.requests("wizard.from_description").length, 0);
  await arrive();
  assert.equal(page.trials.get("run-1").proposal.calls[0].arguments.replaces, "Something new.");
  await arrives(page);
  await describe(page); // nobody has decided about the first one yet
  assert.equal(go(page).disabled, true);
  await press(page.ids["wizard"], "Use all proposals");
  await arrive();
  const [details, tool] = [DETAILS, "send email"].map(page.part);
  await press(details, "Add a detail");
  const hint = details.querySelectorAll("input").filter((each) => each.type === "text").at(-1);
  await page.enter(hint, "With the area code"); // but of what?
  await describe(page);
  assert.match(page.ids["notice"].textContent, /this is not stored yet: What should it find out\?/);
  assert.equal(page.requests("wizard.from_description").length, 1);

  await page.enter(hint, "");
  await describe(page); // nobody has said yet where the emails go, but a proposal never does that
  await arrives(page, "run-2");
  assert.match(tool.textContent, /Still to do: type what "to" always is/);
  assert.doesNotMatch(tool.textContent, /This is a proposal/);
});

test("without a key for the model there is no proposal, and the page says how to store one", async (t) => {
  const page = await open(t, {}, undefined, ready);
  const there = page.all["/v1/workspace.inspect"];
  there.models[0].key_stored = false;
  await choose(page, "Bicycle shop");
  const { wizard } = page.ids;
  assert.match(wizard.textContent, /uv run arrokothi key gemini/);
  assert.equal(wizard.querySelector("button").disabled, true);
  there.models[0].key_stored = true;
  await page.pass(LOOK_AGAIN);
  assert.equal(wizard.querySelector("button").disabled, false);
  assert.doesNotMatch(wizard.textContent, /arrokothi key/);
});

const say = async (page, words) => {
  page.ids["try-text"].value = words;
  page.ids["try-form"].onsubmit({ preventDefault() {} });
  await settled();
};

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
  assert.deepEqual([empty.ids["name-it"].hidden, empty.ids["draft"].hidden, empty.ids["notice"].hidden], [false, true, true]);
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
