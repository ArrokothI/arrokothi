/**
 * What a click does, and when it does nothing. The page is the built one. The browser is a small stand-in: elements,
 * clicks, and time that a test moves. The idea of the stand-in and the inbox's cases come from Gemini's security review.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const PAGE = new URL("../src/arrokothi/service/page/", import.meta.url);
const [REST, LOOK_AGAIN] = [700, 2000]; // milliseconds, as in page.ts

class Stand {
  nodes = []; parentElement = null; dataset = {}; names = new Set(); listeners = []; onclick = null;
  hidden = false; disabled = false; value = ""; scrollTop = 0; scrollHeight = 0; clientHeight = 0;
  get className() { return [...this.names].join(" "); }
  set className(words) { this.names = new Set(words.split(" ").filter(Boolean)); }
  get classList() {
    const names = this.names;
    return {
      add: (name) => names.add(name), remove: (name) => names.delete(name), contains: (name) => names.has(name),
      toggle: (name, on) => (on ? names.add(name) : names.delete(name)),
    };
  }
  get children() { return this.nodes.filter((node) => node instanceof Stand); }
  get lastElementChild() { return this.children.at(-1) ?? null; }
  get textContent() { return this.nodes.map((node) => node.textContent ?? node).join(""); }
  set textContent(words) { this.replaceChildren(words); }
  append(...nodes) {
    for (const node of nodes) {
      if (node instanceof Stand) { node.remove(); node.parentElement = this; }
      this.nodes.push(node);
    }
  }
  replaceChildren(...nodes) { this.children.forEach((child) => child.remove()); this.nodes = []; this.append(...nodes); }
  remove() {
    this.parentElement?.nodes.splice(this.parentElement.nodes.indexOf(this), 1);
    this.parentElement = null;
  }
  querySelectorAll(what) {
    const fits = (each) => (what.startsWith(".") ? each.names.has(what.slice(1)) : each.tag === what);
    return this.children.flatMap((child) => [...(fits(child) ? [child] : []), ...child.querySelectorAll(what)]);
  }
  querySelector(what) { return this.querySelectorAll(what)[0] ?? null; }
  setAttribute() {}
  focus() {}
  reportValidity() { return true; }
  addEventListener(kind, listener, first) { assert.deepEqual([kind, first], ["click", true]); this.listeners.push(listener); }
  /** A mouse, a finger or a key: for a button, a browser makes a click of each. Who listens around it hears it first. */
  click() {
    if (this.disabled) return;
    const around = [];
    for (let at = this; at !== null; at = at.parentElement) around.unshift(at);
    let stopped = false;
    for (const listener of around.flatMap((each) => each.listeners)) listener({ stopPropagation: () => (stopped = true) });
    if (!stopped) this.onclick?.({});
  }
}

let loaded = 0;

/** The page with these answers. An answer may be a function, and a `Response` or an error in it is one. */
async function load(t, answers) {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const ids = {};
  for (const [tag, name, id] of readFileSync(new URL("index.html", PAGE), "utf8").matchAll(/<(\w+)[^>]* id="([^"]+)"[^>]*>/g)) {
    ids[id] = Object.assign(new Stand(), { tag: name, hidden: tag.includes(" hidden") });
  }
  ids["inbox"].append(ids["waiting"], ids["emails"]);
  new Stand().append(ids["end"]);
  const all = {
    "/lab/about": { blueprint: "lead-agent@2", model: null, test_emails: false },
    "/v1/execution.list": { executions: [] }, "/v1/approval.list": { approvals: [] },
    "/v1/execution.stream": () => new Promise(() => {}), ...answers,
  };
  const asked = [];
  const kept = new Map();
  const fetch = async (path, { body }) => {
    asked.push([path, body]);
    const answer = await (typeof all[path] === "function" ? all[path](JSON.parse(body)) : all[path]);
    return answer instanceof Response ? answer : { ok: true, status: 200, json: async () => answer };
  };
  const globals = {
    fetch, window: {}, location: { hash: `#${"k".repeat(43)}` }, history: { replaceState() {} },
    sessionStorage: { getItem: (name) => kept.get(name) ?? null, setItem: (name, value) => kept.set(name, value) },
    document: {
      hidden: false, title: "", getElementById: (id) => ids[id], createElement: (tag) => Object.assign(new Stand(), { tag }),
    },
  };
  for (const [name, value] of Object.entries(globals)) Object.defineProperty(globalThis, name, { value, configurable: true });
  const settled = async () => { for (let i = 0; i < 5; i++) await new Promise(setImmediate); };
  await import(new URL(`page.js?${++loaded}`, PAGE));
  await settled();
  return {
    ids, all,
    asked: (path) => asked.filter(([each]) => each === path).map(([, body]) => body),
    cards: () => ids["waiting"].children,
    pass: async (ms) => { t.mock.timers.tick(ms); await settled(); },
    press: async (place, label) => {
      const found = place.querySelectorAll("button").find((each) => each.textContent === label);
      assert.ok(found, `no button "${label}"`);
      found.click();
      await settled();
    },
  };
}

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
  const summary = { id: "execution-1", principal: "business-owner", state: "WAITING", first_input: { text: "Hello" }, actions: [] };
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

test("nobody writes in a website visitor's place", async (t) => {
  const summary = { id: "execution-1", principal: "site:a-key", state: "WAITING", first_input: { text: "Hello" }, actions: [] };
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
