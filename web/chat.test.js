/** What the visitor's chat window asks, shows and keeps. The window is the built one, in a stand-in for a browser. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { PAGE, Stand, elements, press, settled, stand } from "./stand.js";

const [REST, SOON, LATER, PATIENCE] = [700, 1000, 3000, 30_000]; // milliseconds, as in parts.ts and chat.ts
const [KEY, SITE, CALL] = ["a-key", "https://www.example.com", "Please call us: 555-0100"];
const [ID, TOKEN] = ["execution-1", "token-1"];
const YES = "Yes, send exactly this";
const at = "2026-12-25T12:00:00Z";

const visitor = (position, text) => ({ position, accepted_at: at, who: "visitor", payload: { text } });
const agent = (position, text) => ({ position, accepted_at: at, who: "agent", payload: { text } });
const record = (state, messages = [], actions = []) => ({ after }) => ({
  state, waits_for_message: state === "WAITING", messages: messages.filter((each) => each.position > after), actions,
});
const refusal = (status, code, wait) =>
  Response.json({ code, why: "for programs" }, { status, headers: wait ? { "Retry-After": `${wait}` } : {} });
const email = (state, asked = null) => ({ position: 3, created_at: at, label: "Your message", state, asked });
const question = (more = {}) => ({
  request: { execution_id: ID, action_id: "action-1", arguments: { subject: "New lead", ...more } }, request_hash: "hash-1",
});

let loaded = 0;
let showing; // tell the window whether the website shows it

class Observer {
  constructor(tell) { showing = (isIntersecting) => tell([{ isIntersecting }]); }
  observe() {}
}

/**
 * The window with these answers. `kept` is what the browser kept from the website's page before, `chosen` what the
 * builder chose, and `skew` how far the browser's clock is ahead of the service's.
 */
async function open(t, answers, kept = new Map(), { skew = 0, ...chosen } = {}) {
  t.mock.timers.reset();
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: new Date(at) });
  const all = { "execution.create": { execution_id: ID, visitor_token: TOKEN }, "execution.send_input": { position: 9 }, ...answers };
  const [ids, asked] = [elements("chat.html"), []];
  new Stand().append(...Object.values(ids));
  ids["form"].requestSubmit = () => ids["form"].onsubmit({ preventDefault() {} });
  const globals = {
    window: globalThis, IntersectionObserver: Observer, location: { pathname: `/chat/${KEY}`, search: `?site=${encodeURIComponent(SITE)}` },
    localStorage: {
      getItem: (name) => kept.get(name) ?? null, setItem: (name, value) => kept.set(name, value),
      removeItem: (name) => kept.delete(name),
    },
    document: {
      hidden: false, getElementById: (id) => ids[id],
      body: { dataset: { message: CALL, patience: `${PATIENCE / 1000}`, greeting: "", questions: "[]", ...chosen } },
      createElement: (tag) => new Stand(tag),
    },
    fetch: async (path, { headers, body }) => {
      const name = path.replace("../v1/", "");
      asked.push({ name, headers, ...JSON.parse(body) });
      const answer = await (typeof all[name] === "function" ? all[name](JSON.parse(body)) : all[name]);
      if (answer === undefined) throw new TypeError("no connection");
      if (answer instanceof Response) return answer;
      return Response.json(answer, { headers: { Date: new Date(Date.now() - skew).toUTCString() } });
    },
  };
  stand(globals);
  await import(new URL(`chat.js?${++loaded}`, PAGE));
  await settled();
  return {
    ids, all, kept, asked: (name) => asked.filter((each) => each.name === name),
    log: () => ids["log"].children.map((each) => each.textContent),
    pass: async (ms) => {
      for (; ms > 0; ms -= SOON) { t.mock.timers.tick(Math.min(ms, SOON)); await settled(); }
    },
    write: async (words) => {
      ids["text"].value = words;
      ids["form"].requestSubmit();
      await settled();
    },
  };
}

const begun = () => new Map([[`chat ${KEY}`, JSON.stringify({ execution_id: ID, token: TOKEN })]]);
const mine = (kept) => JSON.parse(kept.get(`chat ${KEY}`) ?? "null");

test("in a window of its own, which another website can open, the chat does nothing", async (t) => {
  globalThis.top = globalThis;
  t.after(() => delete globalThis.top);
  let asked = 0;
  const count = () => { asked += 1; };
  await assert.rejects(open(t, { "execution.inspect": count, "execution.create": count }, begun()), /belongs in a frame/);
  t.mock.timers.tick(LATER);
  await settled();
  assert.deepEqual([asked, document.body.textContent], [0, "This chat is not set up for this website."]);
});

test("on a slow connection, nobody can press send before the script is there", async (t) => {
  assert.ok(elements("chat.html")["send"].disabled); // the browser itself would do nothing with the message
  assert.ok(!(await open(t, {})).ids["send"].disabled);
});

test("the first message starts a conversation, and the visitor token reaches it from then on", async (t) => {
  const chat = await open(t, { "execution.inspect": record("RUNNING", [visitor(1, "hello")]) });
  assert.equal(chat.asked("execution.inspect").length, 0); // there is nothing to look at yet
  await chat.write("hello");
  const [made] = chat.asked("execution.create");
  assert.equal(made.text, "hello");
  assert.ok(made.request_key.length >= 32);
  assert.deepEqual([made.headers["Website-Key"], made.headers["Website"], made.headers["Authorization"]], [KEY, SITE, undefined]);
  assert.deepEqual(mine(chat.kept), { execution_id: ID, token: TOKEN, greeting: "" });
  assert.match(chat.ids["standing"].textContent, /writing/);

  chat.all["execution.inspect"] = record("WAITING", [visitor(1, "hello"), agent(2, "Hi! What is your number?")]);
  await chat.pass(SOON);
  assert.deepEqual(chat.log().map((words) => words.replace(/^.*?M/, "")), ["hello", "Hi! What is your number?"]);
  assert.equal(chat.ids["standing"].textContent, "");
  const last = chat.asked("execution.inspect").at(-1);
  assert.deepEqual([last.after, last.headers["Authorization"]], [2, `Bearer ${TOKEN}`]);
  await chat.write("555-0100");
  const [said] = chat.asked("execution.send_input");
  assert.deepEqual([said.text, said.execution_id, said.headers["Authorization"]], ["555-0100", ID, `Bearer ${TOKEN}`]);
});

test("a lost answer or another page of the website makes no second conversation", async (t) => {
  const chat = await open(t, { "execution.create": undefined, "execution.inspect": record("RUNNING") });
  await chat.write("hello");
  await chat.pass(2000);
  const asked = chat.asked("execution.create").map((each) => each.request_key);
  assert.ok(asked.length > 1);

  const next = await open(t, { "execution.inspect": record("RUNNING") }, chat.kept); // before anything has answered
  asked.push(...next.asked("execution.create").map((each) => each.request_key));
  assert.equal(new Set(asked).size, 1);
  assert.deepEqual(mine(next.kept), { execution_id: ID, token: TOKEN, greeting: "" });
  await next.write("one more");
  assert.equal(next.asked("execution.create").length, 1);
});

test("once a message waits for long, the visitor reads what the builder wrote, until there is an answer", async (t) => {
  const skew = 3_600_000;
  const asked = { ...visitor(1, "hello"), accepted_at: new Date(Date.parse(at) - skew - 12 * SOON).toISOString() };
  const chat = await open(t, { "execution.inspect": record("RUNNING", [asked]) }, begun(), { skew });
  for (const state of ["READY", "RUNNING", "READY"]) { // as when the agent is started again and again
    chat.all["execution.inspect"] = record(state, [asked]);
    await chat.pass(5 * SOON);
    assert.equal(chat.ids["sorry"].hidden, true);
    assert.match(chat.ids["standing"].textContent, /writing/);
  }
  await chat.pass(5 * SOON); // 32 seconds since the message, and 20 since this page of the website was opened
  assert.match(chat.ids["sorry"].textContent, /555-0100/);
  assert.deepEqual([chat.ids["sorry"].hidden, chat.ids["standing"].textContent, chat.ids["form"].hidden], [false, "", false]);
  await chat.write("Are you there?"); // the first message still waits
  assert.equal(chat.ids["sorry"].hidden, false);
  chat.all["execution.inspect"] = record("WAITING", [asked, agent(2, "Hi!")]);
  await chat.pass(SOON);
  assert.equal(chat.ids["sorry"].hidden, true);
  assert.match(chat.log().at(-1), /Hi!/);
});

test("without a message that waits, the window counts from the last news, as long as the builder chose", async (t) => {
  const early = { patience: "5" };
  const said = [visitor(1, "hello"), agent(2, "Please check this email.")]; // the visitor did, and hears nothing more
  for (const answer of [undefined, record("RUNNING", said)]) {
    const chat = await open(t, { "execution.inspect": answer }, begun(), early);
    await chat.pass(3 * SOON);
    if (answer) chat.all["execution.inspect"] = record("READY", said); // the same work again, and no news
    await chat.pass(2 * SOON);
    assert.equal(chat.ids["sorry"].hidden, true);
    await chat.pass(2 * SOON);
    assert.equal(chat.ids["sorry"].hidden, false);
  }
});

test("the greeting and the questions stand there from the start, and a click sends the question", async (t) => {
  const [cost, hours] = ["What does it cost?", "When are you open?"];
  const chosen = { greeting: "Hello! <b>What</b> do you need?", questions: JSON.stringify([cost, hours]) };
  const chat = await open(t, { "execution.inspect": record("RUNNING", [visitor(1, cost)]) }, new Map(), chosen);
  assert.deepEqual(chat.log(), [`Assistant${chosen.greeting}`, cost + hours]);
  await press(chat.ids["log"], cost); // it has just appeared under the pointer
  assert.equal(chat.asked("execution.create").length, 0);
  await chat.pass(REST);
  await press(chat.ids["log"], cost);
  const [{ name, headers, request_key, ...made }] = chat.asked("execution.create");
  assert.deepEqual(made, { text: cost });
  assert.equal(chat.log().length, 2);
  assert.match(chat.log()[1], /^You.*What does it cost\?$/);

  // On the website's next page, the agent has a newer version. This conversation goes on with the older one.
  const newer = { ...chosen, greeting: "Good day!" };
  const next = await open(t, { "execution.inspect": record("COMPLETED", [visitor(1, cost)]) }, chat.kept, newer);
  assert.equal(next.log()[0], `Assistant${chosen.greeting}`);
  await press({ querySelectorAll: () => [next.ids["new"]] }, next.ids["new"].textContent);
  assert.deepEqual(next.log(), ["AssistantGood day!", cost + hours]);
  assert.equal((await open(t, { "execution.inspect": record("WAITING") }, begun(), newer)).log().length, 0); // it had none
});

test("a conversation that failed, or cannot be started, shows what the builder wrote and not the reason", async (t) => {
  const failed = await open(t, { "execution.inspect": record("FAILED", [visitor(1, "hello")]) }, begun());
  assert.match(failed.ids["sorry"].textContent, /555-0100/);
  assert.equal(failed.ids["form"].hidden, true);
  await press({ querySelectorAll: () => [failed.ids["new"]] }, failed.ids["new"].textContent);
  assert.deepEqual([failed.log(), failed.ids["form"].hidden, mine(failed.kept)], [[], false, null]);

  for (const no of [() => refusal(429, "full"), () => refusal(429, "too_many", 3000), () => refusal(403, "not_allowed")]) {
    const chat = await open(t, { "execution.create": no });
    await chat.write("hello");
    assert.match(chat.ids["sorry"].textContent, /555-0100/);
    assert.doesNotMatch(chat.ids["sorry"].textContent, /for programs/);
    assert.deepEqual([chat.ids["text"].value, mine(chat.kept)], ["hello", null]); // the words are not lost
    chat.all["execution.create"] = { execution_id: ID, visitor_token: TOKEN };
    chat.all["execution.inspect"] = record("RUNNING");
    await chat.write("hello");
    assert.equal(chat.ids["sorry"].hidden, true);
  }
});

test("whoever writes too fast waits, and nothing gets lost", async (t) => {
  const chat = await open(t, { "execution.inspect": record("WAITING", [visitor(1, "hello")]) }, begun());
  chat.all["execution.send_input"] = refusal(429, "too_many", 7);
  await chat.write("one more thing");
  chat.all["execution.send_input"] = { position: 2 };
  await chat.pass(6000);
  assert.equal(chat.asked("execution.send_input").length, 1);
  assert.match(chat.log().at(-1), /Sending…one more thing/);
  await chat.pass(SOON);
  const [first, second] = chat.asked("execution.send_input");
  assert.deepEqual(first, second);
});

test("the visitor sees the exact request, and a yes covers just that", async (t) => {
  const asked = email("waits", question({ body: "Call me\u202e 0010-555" }));
  const chat = await open(t, { "execution.inspect": record("WAITING", [agent(2, "I have sent it!")], [asked]) }, begun());
  const card = () => chat.ids["log"].children.at(-1);
  assert.match(card().textContent, /^Your message.*subjectNew leadbodyCall me⟨U\+202E⟩ 0010-555/);
  chat.all["approval.decide"] = { approved: true };
  await press(card(), YES);
  assert.equal(chat.asked("approval.decide").length, 0); // it has just appeared under the pointer
  await chat.pass(REST);
  chat.all["execution.inspect"] = record("WAITING", [], [email("waits")]);
  await press(card(), YES);
  const [{ approve, action_id, request_hash, execution_id }] = chat.asked("approval.decide");
  assert.deepEqual([approve, action_id, request_hash, execution_id], [true, "action-1", "hash-1", ID]);
  for (const [state, said] of [["waits", /not done yet/], ["done", /is done/], ["not done", /was not done/], ["unknown", /cannot tell.*555-0100/]]) {
    chat.all["execution.inspect"] = record("WAITING", [], [email(state)]);
    await chat.pass(LATER);
    assert.match(card().textContent, said); // whatever the agent says
    assert.equal(card().querySelectorAll("button").length, 0);
  }
});

test("a changed email takes the place of the old one, and a late yes to the old one does nothing", async (t) => {
  const chat = await open(t, { "execution.inspect": record("WAITING", [], [email("waits", question())]) }, begun());
  await chat.pass(REST);
  const changed = { ...question({ body: "555-0199" }), request_hash: "hash-2" };
  chat.all["approval.decide"] = refusal(409, "conflict");
  chat.all["execution.inspect"] = record("WAITING", [], [email("not done"), { ...email("waits", changed), position: 5 }]);
  await press(chat.ids["log"], YES);
  const cards = chat.ids["log"].children;
  assert.equal(cards.length, 2);
  assert.match(cards[0].textContent, /was not done/);
  assert.match(cards[1].textContent, /555-0199/);
});

test("a closed or hidden window asks nothing", async (t) => {
  const chat = await open(t, { "execution.inspect": record("WAITING", [visitor(1, "hello")]) }, begun());
  const before = chat.asked("execution.inspect").length;
  showing(false); // the website has closed it
  await chat.pass(20_000);
  assert.equal(chat.asked("execution.inspect").length, before);
  showing(true);
  await settled();
  assert.ok(chat.asked("execution.inspect").length > before);
});

test("a conversation that this browser can no longer reach gives way to a new one", async (t) => {
  const chat = await open(t, { "execution.inspect": refusal(404, "not_found") }, begun());
  assert.deepEqual([mine(chat.kept), chat.ids["sorry"].hidden, chat.ids["form"].hidden], [null, true, false]);
});
