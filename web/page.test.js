/**
 * What a click on the owner's page does, and when it does nothing. The page is the built one, in a stand-in for a
 * browser. The inbox's cases come from Gemini's security review.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ownersPage as load } from "./stand.js";

const [REST, LOOK_AGAIN] = [700, 2000]; // milliseconds, as in page.ts

const approval = (n, more = {}) => ({
  request: {
    execution_id: `execution-${n}`, action_id: `action-${n}`, operation: "send_email", account: "leads-mailbox",
    arguments: { to: "owner@example.test", subject: `Lead ${n}`, ...more },
  },
  request_hash: `hash-${n}`, fixed_arguments: ["to"], asked_at: "2026-12-25T12:00:00Z",
});
const YES = "Yes, exactly this";
const decided = (page) => page.asked("/v1/approval.decide").map((body) => JSON.parse(body));

test("while something in the inbox moves, it takes no click and no key", async (t) => {
  const page = await load(t, {
    "/v1/approval.list": { approvals: [approval(1), approval(2)] },
    "/v1/approval.decide": ({ approve }) => ({ approved: approve }),
  });
  await page.pass(REST);
  page.all["/v1/approval.list"] = { approvals: [approval(2)] }; // the agent has taken the first one back
  await page.pass(LOOK_AGAIN);
  const [first, second] = page.cards();
  assert.match(first.textContent, /no longer asked/);
  await page.press(second, YES);
  assert.deepEqual(decided(page), []); // the first card has another height now, so the second one has moved
  await page.pass(REST);
  await page.press(first, "Put away");
  await page.press(second, YES);
  assert.deepEqual(decided(page), []);
  await page.pass(REST);
  await page.press(second, YES);
  const [{ request_key, ...yes }] = decided(page);
  assert.deepEqual(yes, { action_id: "action-2", request_hash: "hash-2", approve: true });
});

test("a yes that nobody answers is sent again, as the same request", async (t) => {
  let down = true;
  const page = await load(t, {
    "/v1/approval.list": { approvals: [approval(1)] },
    "/v1/approval.decide": () => (down ? Promise.reject(new TypeError("Failed to fetch")) : { approved: true }),
  });
  await page.pass(REST);
  await page.press(page.cards()[0], YES);
  await page.press(page.cards()[0], YES); // locked until there is an answer
  await page.pass(250);
  assert.equal(page.ids["silent"].hidden, false);
  down = false;
  await page.pass(500);
  await page.pass(4000);
  const sent = page.asked("/v1/approval.decide");
  assert.equal(sent.length, 3);
  assert.equal(new Set(sent).size, 1);
  assert.equal(page.cards().length, 0); // even though this list, from before the yes, still names it
});

test("a refusal is not sent again, and the words come back into the box", async (t) => {
  const page = await load(t, { "/v1/execution.create": () => new Response("Content Too Large", { status: 413 }) });
  page.ids["text"].value = "much too long";
  page.ids["form"].onsubmit({ preventDefault() {} });
  await page.pass(0);
  await page.pass(4000);
  assert.equal(page.asked("/v1/execution.create").length, 1);
  assert.equal(page.ids["text"].value, "much too long");
  assert.match(page.ids["notice"].textContent, /this is too long/);
});

test("an argument's name is shown exactly, and cannot pass for one that the blueprint fixed", async (t) => {
  const more = { "to fixed by the blueprint": "someone@else.test", "note\u202e": "hello" };
  const page = await load(t, { "/v1/approval.list": { approvals: [approval(1, more)] } });
  const names = page.cards()[0].querySelectorAll("dt");
  assert.deepEqual(
    names.map((each) => [each.nodes[0], each.querySelectorAll(".fixed").length]),
    [["to", 1], ["subject", 0], ["to fixed by the blueprint", 0], ["note⟨U+202E⟩", 0]],
  );
});

test("a result that nobody knows stays in the inbox until it is settled, and the page says if there are more", async (t) => {
  const open = Array.from({ length: 11 }, (_, i) => i + 1); // 1 is the oldest
  const numberOf = (id) => Number(id.split("-")[1]);
  const page = await load(t, {
    "/v1/execution.list": ({ unknown, limit }) => ({
      executions: unknown ? open.toReversed().slice(0, limit).map((n) => ({ id: `execution-${n}` })) : [],
    }),
    "/v1/execution.inspect": ({ execution_id }) => {
      const n = numberOf(execution_id);
      const state = open.includes(n) ? "unknown" : "done";
      const action = { id: `action-${n}`, operation: "send_email", arguments: { subject: `Lead ${n}` }, attempts: [], disputed: false };
      return { id: execution_id, actions: [{ ...action, state, responsible: "execution" }] };
    },
    "/v1/effect.resolve_unknown": ({ action_id }) => { open.splice(open.indexOf(numberOf(action_id)), 1); return {}; },
  });
  const inbox = () => page.cards().map((card) => (card.names.has("gone") ? "gone" : card.querySelector("dd").textContent));
  const settle = async (n) => {
    await page.pass(REST);
    await page.press(page.cards()[inbox().indexOf(`Lead ${n}`)], "It happened");
    await page.pass(LOOK_AGAIN);
  };
  const leads = (...numbers) => numbers.map((n) => `Lead ${n}`);
  assert.deepEqual(inbox(), leads(11, 10, 9, 8, 7, 6, 5, 4, 3, 2));
  assert.deepEqual([page.ids["more"].hidden, document.title], [false, "(10+) ArrokothI"]);
  open.push(12);
  await page.pass(LOOK_AGAIN);
  assert.deepEqual(inbox(), leads(11, 10, 9, 8, 7, 6, 5, 4, 3, 2)); // a newer one has pushed none out
  await settle(11);
  assert.deepEqual(inbox(), leads(10, 9, 8, 7, 6, 5, 4, 3, 2, 12));
  assert.equal(page.ids["more"].hidden, false);
  await settle(10);
  await page.pass(LOOK_AGAIN);
  assert.deepEqual(inbox(), leads(9, 8, 7, 6, 5, 4, 3, 2, 12, 1)); // the oldest came up in the end
  assert.deepEqual([page.ids["more"].hidden, document.title], [true, "(10) ArrokothI"]);
});

test("a conversation on hold is in the inbox with its reason, until a person ends it or it goes on", async (t) => {
  const held = new Map([["execution-1", "The program failed. It was already run 4 times"], ["execution-2", "No worker has its program"]]);
  const page = await load(t, {
    "/v1/execution.list": ({ held: asked }) => ({ executions: asked ? [...held.keys()].map((id) => ({ id })) : [] }),
    "/v1/execution.inspect": ({ execution_id: id }) => ({ id, held: held.get(id) ?? null, actions: [] }),
    "/v1/execution.cancel": ({ execution_id: id }) => { held.delete(id); return {}; },
  });
  const [first, second] = page.cards();
  assert.match(first.textContent, /on hold.*It was already run 4 times\./);
  assert.equal(document.title, "(2) ArrokothI");
  await page.pass(REST);
  await page.press(first, "End this conversation");
  assert.deepEqual(page.asked("/v1/execution.cancel").map((body) => JSON.parse(body).execution_id), ["execution-1"]);
  assert.deepEqual(page.cards(), [second]);
  held.clear(); // a worker with its program has come, and it goes on
  await page.pass(LOOK_AGAIN);
  assert.match(second.textContent, /no longer on hold/);
  await page.pass(REST);
  await page.press(second, "Put away");
  assert.deepEqual([page.cards().length, document.title], [0, "ArrokothI"]);
});

test("the second half of a double click does not end a conversation", async (t) => {
  const summary = { id: "execution-1", principal: "business-owner", blueprint: "lead-agent@2", state: "WAITING", first_input: { text: "Hello" }, actions: [] };
  const page = await load(t, {
    "/v1/execution.list": ({ unknown }) => ({ executions: unknown ? [] : [summary] }),
    "/v1/execution.inspect": { ...summary, events: [], emissions: [], actions: [] },
    "/v1/execution.cancel": {},
  });
  const cancelled = () => page.asked("/v1/execution.cancel").length;
  const end = page.ids["end"];
  page.ids["list"].children[0].click();
  await page.pass(0);
  end.click();
  end.click();
  assert.deepEqual([end.textContent, cancelled()], ["End it for good?", 0]);
  await page.pass(REST);
  await page.pass(4000); // no answer is no
  assert.deepEqual([end.textContent, cancelled()], ["End", 0]);
  end.click();
  await page.pass(REST);
  end.click();
  await page.pass(0);
  assert.equal(cancelled(), 1);
});

test("a conversation says which of the owner's agents is in it", async (t) => {
  const built = { id: "execution-1", principal: "site:a-key", blueprint: "agent-1@0123456789ab", state: "WAITING", first_input: { text: "Hello" }, actions: [] };
  const own = { ...built, id: "execution-2", principal: "business-owner", blueprint: "lead-agent@2", first_input: { text: "A test" } };
  const wizard = { ...own, id: "execution-3", blueprint: "wizard@0123456789ab", state: "COMPLETED" }; // nobody talks there
  const page = await load(t, {
    "/v1/blueprint.list": { blueprints: [{ blueprint: "agent-1", name: "Bicycle shop" }] },
    "/v1/execution.list": ({ unknown, held }) => ({ executions: unknown || held ? [] : [wizard, built, own] }),
    "/v1/approval.list": { approvals: [approval(1), approval(2)] },
  });
  const list = page.ids["list"].children.map((each) => each.textContent);
  assert.deepEqual(list, ["HelloBicycle shop: Waits for the visitor", "A testYour turn"]);
  assert.match(page.cards()[0].textContent, /From the conversation Hello with Bicycle shop/);
  assert.doesNotMatch(page.cards()[1].textContent, / with /);
});

test("nobody writes in a website visitor's place", async (t) => {
  const summary = { id: "execution-1", principal: "site:a-key", blueprint: "lead-agent@2", state: "WAITING", first_input: { text: "Hello" }, actions: [] };
  const said = { source: "input", position: 1, accepted_at: "2026-12-25T12:00:00Z", payload: { text: "Hello" } };
  const page = await load(t, {
    "/v1/execution.list": ({ unknown, held }) => ({ executions: unknown || held ? [] : [summary] }),
    "/v1/execution.inspect": { ...summary, events: [said], emissions: [], actions: [] },
  });
  assert.equal(page.ids["form"].hidden, false); // a new test chat
  page.ids["list"].children[0].click();
  await page.pass(0);
  assert.equal(page.ids["form"].hidden, true);
  assert.match(page.ids["log"].textContent, /^The visitor, /);
});

const MINUTE = 60_000;
const lead = (n, more = {}) => ({
  id: `execution-${n}`, principal: "site:a-key", blueprint: "lead-agent@2", state: "WAITING", first_input: { text: `Hello ${n}` }, actions: [],
  changed_at: new Date(Date.now() - 6 * MINUTE).toISOString(),
  fields: { position: 10 + n, accepted_at: "2026-12-28T12:00:00Z", payload: [{ name: "Name", value: `Zoë ${n}` }, { name: "Phone", value: null }], set_aside: false },
  ...more,
});
/** The page with these leads. A test can change the list. */
const withLeads = (t, leads, more = {}) =>
  load(t, {
    "/v1/execution.list": ({ undelivered }) => ({ executions: undelivered ? [...leads] : [] }),
    "/v1/execution.set_aside": ({ execution_id }) => { leads.splice(leads.findIndex(({ id }) => id === execution_id), 1); return {}; },
    ...more,
  });

test("a lead that nobody got is in the inbox once the visitor has gone quiet, until a person is done with it", async (t) => {
  const just = new Date().toISOString();
  const email = (more) => ({ id: "action-1", operation: "send_email", responsible: "execution", ...more });
  const asked = email({ state: "waits", disposition: "waiting for approval", approver: "business-owner" });
  const leads = [
    lead(1), lead(2, { changed_at: just }), lead(3, { changed_at: just, state: "CANCELLED" }),
    lead(4, { actions: [asked] }), // the inbox asks about the email itself
    lead(5, { actions: [email({ state: "unknown", disposition: "open", certainty: "unknown" })] }), // and here whether it went out
    lead(6, { actions: [{ ...asked, approver: "visitor" }] }),
  ];
  const page = await withLeads(t, leads);
  const [one, three, six] = page.cards();
  assert.deepEqual([page.cards().length, document.title], [3, "(3) ArrokothI"]);
  assert.match(one.textContent, /nothing has gone out.*NameZoë 1Phonenot given.*not asked to do anything.*Hello 1/);
  assert.match(three.textContent, /Zoë 3/);
  assert.match(six.textContent, /send email: Waits for the visitor's yes\./);
  await page.pass(REST);
  await page.press(one, "Done");
  const [{ request_key, ...body }] = page.asked("/v1/execution.set_aside").map((each) => JSON.parse(each));
  assert.deepEqual(body, { execution_id: "execution-1", fields: 11 });
  assert.deepEqual(page.cards(), [three, six]);
});

test("a lead that is in the inbox stays there while the visitor writes, and newer details stand in a card of their own", async (t) => {
  const leads = [lead(1)];
  const page = await withLeads(t, leads);
  const [first] = page.cards();
  leads[0] = lead(1, { state: "RUNNING", changed_at: new Date().toISOString() });
  await page.pass(LOOK_AGAIN);
  assert.deepEqual([page.cards(), first.names.has("gone")], [[first], false]);
  leads[0] = lead(1, { fields: { ...leads[0].fields, position: 20, payload: [{ name: "Name", value: "Tom" }] } });
  await page.pass(LOOK_AGAIN);
  const [, second] = page.cards();
  assert.match(first.textContent, /This has changed/);
  assert.match(second.textContent, /NameTom/);
  await page.pass(REST);
  await page.press(second, "Done");
  assert.equal(JSON.parse(page.asked("/v1/execution.set_aside")[0]).fields, 20);
});

test("somebody is done with details that have changed meanwhile: the page says so", async (t) => {
  const no = () => new Response(JSON.stringify({ code: "conflict", why: "Look at the newest ones" }), { status: 409 });
  const page = await withLeads(t, [lead(1)], { "/v1/execution.set_aside": no });
  await page.pass(REST);
  await page.press(page.cards()[0], "Done");
  assert.match(page.ids["notice"].textContent, /Look at the newest ones/);
  assert.equal(page.cards().length, 1);
});

test("the inbox shows ten leads at a time, and says that there are more", async (t) => {
  const leads = Array.from({ length: 11 }, (_, i) => lead(11 - i));
  const page = await withLeads(t, leads);
  assert.deepEqual([page.cards().length, page.ids["more"].hidden, document.title], [10, false, "(10+) ArrokothI"]);
  leads.unshift(lead(12));
  await page.pass(LOOK_AGAIN);
  assert.ok(!page.cards().some((card) => card.names.has("gone"))); // a newer one has pushed none out
  for (const n of [11, 10]) {
    await page.pass(REST);
    await page.press(page.cards().find((card) => card.textContent.includes(`Zoë ${n}`)), "Done");
  }
  assert.deepEqual([page.cards().length, page.ids["more"].hidden], [10, true]);
});

test("the conversation shows what the agent has understood, and only the newest of it", async (t) => {
  const at = "2026-12-28T12:00:00Z";
  const saved = (position, value) => ({ position, accepted_at: at, key: "fields", kind: "fields", payload: [{ name: "Name", value }, { name: "Urgent", value: false }] });
  const summary = { ...lead(1), changed_at: new Date().toISOString() };
  const page = await load(t, {
    "/v1/execution.list": ({ unknown, held, undelivered }) => ({ executions: unknown || held || undelivered ? [] : [summary] }),
    "/v1/execution.inspect": {
      ...summary, events: [{ source: "input", position: 1, accepted_at: at, payload: { text: "Hello" } }],
      emissions: [saved(2, "Zoe"), { position: 3, accepted_at: at, kind: "message", payload: { text: "Hi." } }, saved(5, "Zo\u200be")],
    },
  });
  page.ids["list"].children[0].click();
  await page.pass(0);
  const shown = page.ids["log"].children.map((each) => each.textContent);
  assert.equal(shown.length, 3);
  assert.match(shown[2], /^What the agent has understood so farNameZo⟨U\+200B⟩eUrgentno$/);
});

test("the page begins with the agents, and from then on with what the person looked at last", async (t) => {
  const [browser, there] = [new Map(), { "/v1/workspace.inspect": { models: [], tools: [], approvers: [], defaults: {} } }];
  const begins = async () => {
    t.mock.timers.reset();
    const page = await load(t, there, new Map(), browser);
    assert.equal(page.ids["notice"].hidden, true);
    return [page, ["chats", "chat", "inbox", "agents", "agent", "try"].filter((id) => !page.ids[id].hidden)];
  };
  const [first, shown] = await begins();
  assert.deepEqual(shown, ["agents", "agent", "try"]);
  first.ids["to-chats"].onclick();
  const [second, then] = await begins();
  assert.deepEqual(then, ["chats", "chat", "inbox"]);
  second.ids["to-agents"].onclick();
  assert.deepEqual((await begins())[1], shown);
});
