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
  assert.deepEqual([page.ids["name-it"].hidden, page.ids["draft"].hidden, page.ids["try-it"].hidden], [false, true, true]);
  page.ids["name"].value = "Bicycle shop";
  page.ids["name-it"].onsubmit({ preventDefault() {} });
  await page.pass(0);
  assert.deepEqual([page.ids["name-it"].hidden, page.ids["draft"].hidden, page.ids["try-it"].hidden], [true, false, false]);
  assert.equal(document.activeElement, page.part("What is it for?").querySelector("textarea"));
  assert.match(page.card().textContent, /It can only talk\..*This stops it from running:it has no instructions/);
  assert.equal(page.publish().disabled, true);
  await page.enter(page.part("Name").querySelector("input"), "Bicycles");
  await page.enter(page.part("What is it for?").querySelector("textarea"), " Answer the visitors. ");
  const [greeting, questions] = page.part("How does the chat begin?").querySelectorAll("textarea");
  await page.enter(greeting, "Hello!");
  await page.enter(questions, "How much?\n\n When? ");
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
    ["How does the chat begin?", ({ draft }) => (draft.opening = { greeting: "Theirs", questions: ["Why?", "When?"] }),
      (page, part) => page.enter(part.querySelector("textarea"), "Mine"), ["Theirs", "Why?\nWhen?"], ({ draft }) => draft.opening.greeting],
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
      assert.ok(beside.querySelectorAll("input, textarea, select, button").every((each) => each.disabled || each.readOnly));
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
