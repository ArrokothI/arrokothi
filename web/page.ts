/**
 * The page of `arrokothi serve`: a chat to try the agent, and the inbox of the person who says yes or no.
 *
 * It shows the Kernel's record and nothing else. After every change it asks for the record again and draws what
 * changed. Everything that somebody wrote is put on the page as text, never as HTML.
 */
import type { paths } from "./api.js";
import { type Action, type ActionState, type Entry, type Execution, type Summary } from "./words.js";
import { $, button, drawRequest, h, resting, show, small, time } from "./parts.js";
import { brief, events, exact, fieldsOf, fromWebsite, outcome, standing, text, timeline } from "./words.js";

type NameOf<Path> = Path extends `/v1/${infer Name}` ? Name : never;
type Name = NameOf<keyof paths>;
type Post<N extends Name> = paths[`/v1/${N}`]["post"];
type Body<N extends Name> = NonNullable<Post<N>["requestBody"]>["content"]["application/json"];
type Answer<N extends Name> = Post<N>["responses"][200]["content"] extends { "application/json": infer A } ? A : never;
type Approval = Answer<"approval.list">["approvals"][number];
type Email = { seq: number; committed_at: string; to: string; subject: string; body: string };

const KEY = /^#([A-Za-z0-9_-]{43})$/;
const LOOK_AGAIN = 2000; // milliseconds, for the inbox and the list. The open conversation has a stream
const REST = 700; // milliseconds in which a second click is no answer
const MOST = 10; // conversations of one kind in the inbox at the same time, such as those on hold
const QUIET = 5 * 60_000; // milliseconds without news, after which somebody should look at a lead that nobody got
const LEADS = 100; // of them that one look asks for

// ------------------------------------------------------------------------------ asking

class Refusal extends Error {}
class NoAnswer extends Error {}

/** The key of the private link. It leaves the address bar at once, and stays in this tab. */
function signIn(): string | null {
  const found = KEY.exec(location.hash);
  if (found) {
    sessionStorage.setItem("key", found[1]!);
    history.replaceState(null, "", "/");
  }
  return sessionStorage.getItem("key");
}

async function request(method: "GET" | "POST", path: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
  let reply: Response;
  try {
    reply = await fetch(path, {
      method, signal: signal ?? null, credentials: "omit", redirect: "error",
      headers: { Authorization: `Bearer ${sessionStorage.getItem("key")}`, "Content-Type": "application/json" },
      body: body === undefined ? null : JSON.stringify(body),
    });
  } catch {
    throw new NoAnswer();
  }
  if (reply.ok) return reply;
  if (reply.status >= 500) throw new NoAnswer();
  if (reply.status === 401) signedOut();
  const problem = (await reply.json().catch(() => null)) as { why?: string } | null;
  throw new Refusal(problem?.why ?? (reply.status === 413 ? "this is too long" : `the program refused it (${reply.status})`));
}

async function ask<N extends Name>(name: N, body: Body<N>): Promise<Answer<N>> {
  const reply = await request("POST", `/v1/${name}`, body);
  return reply.json().catch(() => Promise.reject(new NoAnswer()));
}

/** Do one thing once: the same request with the same key, until there is an answer. */
async function act<N extends Name>(name: N, body: Omit<Body<N>, "request_key">): Promise<Answer<N>> {
  const same = { ...body, request_key: crypto.randomUUID() } as unknown as Body<N>;
  for (let pause = 250; ; pause = Math.min(pause * 2, 4000)) {
    try {
      return await ask(name, same);
    } catch (error) {
      if (!(error instanceof NoAnswer)) throw error;
      silent(true);
      await new Promise((done) => setTimeout(done, pause));
    }
  }
}

// ----------------------------------------------------------------------------- drawing

const title = (payload: unknown): string => [...text(payload).replace(/\s+/g, " ")].slice(0, 70).join("") || "(nothing)";
const named = (operation: string): string => operation.replaceAll("_", " ");
const isLive = (each: { state: string }): boolean => ["READY", "RUNNING", "WAITING"].includes(each.state);

function silent(yes: boolean): void {
  $("silent").hidden = !yes;
}

function signedOut(): void {
  sessionStorage.removeItem("key");
  $("app").hidden = true;
  $("signed-out").hidden = false;
}

function notice(words: string): void {
  $("notice").hidden = words === "";
  $("notice").replaceChildren(h("p", { textContent: words }), button("OK", () => notice("")));
}

const why = (error: unknown): string => (error instanceof Error && error.message ? error.message : String(error));

// ------------------------------------------------------------------------------- state

let open: string | null = null; // the conversation on the screen
let record: Execution | null = null; // what the Kernel last said about it
let sending: { to: string | null; at: string; words: string } | null = null; // a message that is not confirmed yet
let blueprint = "";
let following: AbortController | null = null;
let uncertain: string[] = []; // the conversations in the inbox with a result that nobody knows
let onHold: string[] = []; // and those that go no further
let left: string[] = []; // and those with details that nothing has passed on

let loading = false;
let again = false;

/** Ask for everything on the screen, and draw it. */
async function refresh(): Promise<void> {
  again = true;
  if (loading) return;
  loading = true;
  try {
    while (again) {
      again = false;
      await load();
    }
    silent(false);
  } catch (error) {
    if (error instanceof NoAnswer) silent(true);
    else notice(why(error));
  } finally {
    loading = false;
  }
}

async function load(): Promise<void> {
  const shown = open;
  const list = await ask("execution.list", { limit: 30 }); // alone, because the program may be down
  const [unknown, held, undelivered, waiting, found, emails] = await Promise.all([
    some(uncertain, { unknown: true }),
    some(onHold, { held: true }),
    ask("execution.list", { limit: LEADS, undelivered: true }),
    ask("approval.list", {}),
    shown === null ? null : ask("execution.inspect", { execution_id: shown }),
    $("emails").hidden ? null : request("GET", "/lab/emails").then((reply) => reply.json() as Promise<{ emails: Email[] }>),
  ]);
  uncertain = unknown.records.filter((each) => each.actions.some(isUncertain)).map((each) => each.id);
  onHold = held.records.filter((each) => each.held).map((each) => each.id);
  const leads = undelivered.executions.filter(isLeft);
  const now = [...leads.filter(({ id }) => left.includes(id)), ...leads.filter(({ id }) => !left.includes(id))].slice(0, MOST);
  left = now.map((each) => each.id);
  const more = unknown.more || held.more || leads.length > MOST || undelivered.executions.length === LEADS;
  const names = new Map([...now, ...list.executions].map((summary) => [summary.id, title(summary.first_input)]));
  drawList(list.executions);
  drawInbox(waiting.approvals, unknown.records, held.records, now, names, more);
  if (emails) drawEmails(emails.emails);
  if (shown === open) {
    record = found;
    drawChat();
  }
}

/**
 * The first conversations that need a person for one reason, and whether there are more.
 *
 * The list begins with the newest. What is in the inbox already stays there, and is not pushed out by newer ones.
 */
async function some(here: string[], reason: { unknown?: true; held?: true }): Promise<{ records: Execution[]; more: boolean }> {
  const { executions } = await ask("execution.list", { limit: MOST + 1, ...reason });
  const all = [...new Set([...here, ...executions.map((each) => each.id)])];
  const records = await Promise.all(all.slice(0, MOST).map((id) => ask("execution.inspect", { execution_id: id })));
  return { records, more: all.length > MOST };
}

// -------------------------------------------------------------------------------- chat

function drawList(summaries: Summary[]): void {
  $("new").setAttribute("aria-current", String(open === null));
  show(
    $("list"), summaries,
    (summary) => JSON.stringify([summary.id, brief(summary), summary.id === open]),
    (summary) => {
      const item = button("", () => go(summary.id));
      item.setAttribute("aria-current", String(summary.id === open));
      item.append(h("b", { textContent: title(summary.first_input) }), h("span", { textContent: brief(summary) }));
      return item;
    },
  );
}

function drawEntry(entry: Entry): HTMLElement {
  if (entry.who === "fields") {
    return h("div", { className: "action noted" }, small("What the agent has understood so far"), drawFields(entry.payload));
  }
  if (entry.who !== "record") {
    const visitor = record !== null && fromWebsite(record) ? "The visitor" : "You, as a visitor";
    const who = entry.who === "you" ? visitor : "The agent";
    return h(
      "div", { className: `said ${entry.who}` },
      small(`${who}, ${time(entry.at)}`),
      h("p", { className: "text", textContent: entry.text }),
    );
  }
  const action = entry.action;
  const note = action.evidence.at(-1)?.note;
  const more = h("details", {}, h("summary", { textContent: "Show the request" }), drawRequest(action.arguments));
  if (note) more.append(small(`Last report: ${exact(note)}`));
  return h(
    "div", { className: `action ${action.state.replace(" ", "-")}` },
    small("From the record, not from the agent"),
    h("p", {}, h("b", { textContent: `${named(action.operation)}: ` }), outcome(action)),
    more,
  );
}

function drawFields(payload: unknown): HTMLElement {
  const rows = fieldsOf(payload).flatMap(({ name, value }) => [
    h("dt", { textContent: exact(name) }),
    value === null ? h("dd", { className: "who", textContent: "not given" }) : h("dd", { textContent: exact(value) }),
  ]);
  return h("dl", { className: "fields" }, ...rows);
}

function drawChat(): void {
  const log = $("log");
  const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
  const entries: Entry[] = record === null ? [] : timeline(record);
  const unconfirmed = sending !== null && sending.to === open;
  if (sending !== null && unconfirmed) entries.push({ who: "you", position: -1, at: sending.at, text: sending.words });
  const key = (entry: Entry): string => (entry.who === "record" ? JSON.stringify(entry.action) : `${entry.who} ${entry.position}`);
  show(log, entries, key, drawEntry);
  log.lastElementChild?.classList.toggle("unconfirmed", unconfirmed);
  if (atEnd) log.scrollTop = log.scrollHeight;

  const live = record === null || isLive(record);
  const first = open === null && !unconfirmed ? "Write the first message, as a visitor of the website would." : "";
  $("standing").textContent = record === null ? first : standing(record);
  const model = record?.model;
  $("cost").textContent = model ? `${model.name ?? "The model"}, calls: ${model.calls}, counted as ${model.charged}` : "";
  $("end").hidden = record === null || !live;
  $("form").hidden = !live || Boolean(record?.held) || (record !== null && fromWebsite(record)); // it is the visitor's
  const example = open === null ? "Hello, I am Zoe. I need a new website." : "Your next message, as the visitor";
  $<HTMLTextAreaElement>("text").placeholder = example;
  $<HTMLButtonElement>("send").disabled = sending !== null;
}

/** Open a conversation, or an empty chat for a new one. */
function go(id: string | null): void {
  open = id;
  record = null;
  following?.abort();
  notice("");
  $("log").replaceChildren();
  sure(false);
  drawChat();
  void refresh();
  if (id !== null) void follow(id);
  else $("text").focus();
}

/** Ask for the record again whenever the stream of the open conversation has news. */
async function follow(id: string): Promise<void> {
  const mine = (following = new AbortController());
  let after = 0;
  while (!mine.signal.aborted) {
    try {
      const reply = await request("POST", "/v1/execution.stream", { execution_id: id, after }, mine.signal);
      const reader = reply.body!.pipeThrough(new TextDecoderStream()).getReader();
      let received = "";
      for (let part = await reader.read(); !part.done; part = await reader.read()) {
        const found = events(received + part.value);
        received = found.rest;
        after = Math.max(after, ...found.events.map((event) => event.id));
        if (found.events.length > 0) void refresh();
      }
    } catch (error) {
      if (error instanceof Refusal) return;
    }
    await new Promise((done) => setTimeout(done, LOOK_AGAIN)); // the program has gone away. Go on where we were
  }
}

async function send(): Promise<void> {
  const box = $<HTMLTextAreaElement>("text");
  const words = box.value;
  if (sending !== null || words.trim() === "") return;
  const to = open;
  sending = { to, at: new Date().toISOString(), words };
  box.value = "";
  notice("");
  drawChat();
  try {
    if (to === null) {
      const made = await act("execution.create", { blueprint, payload: { text: words } });
      sending = null;
      if (open === null) go(made.execution_id);
    } else {
      await act("execution.send_input", { execution_id: to, payload: { text: words } });
    }
  } catch (error) {
    notice(`Not sent: ${why(error)}`);
    box.value = [words, box.value].filter(Boolean).join("\n");
  }
  sending = null;
  await refresh();
}

let asking = 0;

/** Ask "End it for good?" on the button itself. The second half of a double click is no answer. */
function sure(ask: boolean): void {
  const self = $<HTMLButtonElement>("end");
  clearTimeout(asking);
  self.textContent = ask ? "End it for good?" : "End";
  self.disabled = ask;
  if (!ask) return;
  asking = setTimeout(() => {
    self.disabled = false;
    asking = setTimeout(() => sure(false), 4000);
  }, REST);
}

async function end(): Promise<void> {
  const id = open;
  if (id === null) return;
  if ($("end").textContent === "End") return sure(true);
  await attempt($("end").parentElement!, () => act("execution.cancel", { execution_id: id }));
  sure(false);
}

// ------------------------------------------------------------------------------- inbox

/** Do something for a person, with the buttons locked until there is an answer. */
async function attempt(place: HTMLElement, doing: () => Promise<unknown>): Promise<void> {
  const buttons = [...place.querySelectorAll("button")];
  buttons.forEach((each) => (each.disabled = true));
  notice("");
  try {
    await doing();
  } catch (error) {
    notice(why(error));
  } finally {
    buttons.forEach((each) => (each.disabled = false));
  }
  await refresh();
}

/** Whether somebody still has to find out if this happened. */
const isUncertain = (action: ActionState): boolean => action.state === "unknown" && action.responsible === "execution";
const isAsked = (action: ActionState): boolean =>
  action.disposition === "waiting for approval" && action.approver !== "visitor";

/**
 * Whether a person should see to a lead now. Not while the visitor may still go on, and not while the inbox asks
 * something else about the same conversation. What is in the inbox already stays there.
 */
const isLeft = (each: Summary): boolean =>
  !each.actions.some((action) => isUncertain(action) || isAsked(action)) &&
  (left.includes(each.id) || !isLive(each) || Date.now() - Date.parse(each.changed_at) > QUIET);

type Item = { key: string; draw: () => HTMLElement; over?: string };
const GONE = "This is no longer asked. If the agent changed it, the new request is below.";
const settled = new Set<string>(); // what the person has put away. A list that was asked for earlier may still name it
const rest = resting($("inbox"));

/**
 * Show what waits for a person, and keep it still: a click must not land on something else than the person read.
 *
 * What is new goes to the end. What is no longer asked stays where it is, until the person puts it away.
 */
function drawInbox(
  approvals: Approval[], unknown: Execution[], held: Execution[], leads: Summary[], names: Map<string, string>, more: boolean,
): void {
  const from = (id: string): HTMLElement =>
    h("p", { className: "who" }, "From the conversation ", button(names.get(id) ?? "Show it", () => go(id), "link"));
  const items: Item[] = [
    ...approvals.map((item) => ({
      key: `${item.request.action_id} ${item.request_hash}`,
      draw: () => drawApproval(item, from(item.request.execution_id)),
    })),
    ...unknown.flatMap((each) =>
      each.actions
        .filter(isUncertain)
        .map((action) => ({ key: `${action.id} ${action.disputed}`, draw: () => drawUnknown(action, from(each.id)) })),
    ),
    ...held.flatMap(({ id, held: reason }) =>
      reason ? { key: `${id} ${reason}`, draw: () => drawHeld(id, reason, from(id)), over: "It is no longer on hold." } : [],
    ),
    ...leads.map((each) => ({
      key: JSON.stringify([each.id, each.fields, each.actions.at(-1)]), draw: () => drawLead(each, from(each.id)),
      over: "This has changed. What still needs you is below.",
    })),
  ];
  const place = $("waiting");
  const here = new Map([...place.children].map((child) => [(child as HTMLElement).dataset["key"]!, child as HTMLElement]));
  for (const item of items.filter((each) => !here.has(each.key) && !settled.has(each.key))) {
    const node = item.draw();
    node.dataset["key"] = item.key;
    node.dataset["over"] = item.over ?? GONE;
    place.append(node);
    rest();
  }
  const asked = new Set(items.map((item) => item.key));
  for (const [key, node] of here) {
    if (asked.has(key) || node.classList.contains("gone")) continue;
    node.classList.add("gone");
    node.querySelector(".buttons")!.replaceChildren(
      h("p", { textContent: node.dataset["over"]! }),
      button("Put away", () => putAway(node)),
    );
    rest();
  }
  if ($("more").hidden === more) {
    $("more").hidden = !more;
    rest();
  }
  $("nothing").hidden = place.children.length > 0;
  document.title = items.length > 0 ? `(${items.length}${more ? "+" : ""}) ArrokothI` : "ArrokothI";
}

function putAway(node: HTMLElement): void {
  settled.add(node.dataset["key"]!);
  node.remove();
  rest();
}

function drawApproval(item: Approval, from: HTMLElement): HTMLElement {
  const place = h("article", {});
  const decide = (approve: boolean): Promise<void> =>
    attempt(place, async () => {
      const { action_id } = item.request;
      const answer = await act("approval.decide", { action_id, request_hash: item.request_hash, approve });
      if (answer.approved !== approve) notice(`This was already decided: ${answer.approved ? "yes" : "no"}.`);
      putAway(place);
    });
  place.append(
    h("h2", { textContent: `May the agent do this: ${named(item.request.operation)}?` }),
    drawRequest(item.request.arguments, item.fixed_arguments),
    small(`Account: ${item.request.account}. Asked at ${time(item.asked_at)}.`),
    from,
    h("div", { className: "buttons" }, button("Yes, exactly this", () => decide(true)), button("No", () => decide(false))),
  );
  return place;
}

function drawUnknown(action: Action, from: HTMLElement): HTMLElement {
  const example = "For example: the service's list of sent emails";
  const looked = h("input", { type: "text", required: true, placeholder: example });
  const place = h("article", {});
  const settle = (answer: "it happened" | "the service rejected it" | "nobody can tell"): Promise<void> | void => {
    if (!looked.reportValidity()) return;
    return attempt(place, async () => {
      await act("effect.resolve_unknown", { action_id: action.id, answer, looked_at: looked.value });
      putAway(place);
    });
  };
  const last = action.attempts.at(-1);
  const tried = `The agent tried it${last ? ` at ${time(last.admitted_at)}` : ""}, and no answer came back.`;
  const sure = [
    button("It happened", () => settle("it happened")),
    button("The service rejected it", () => settle("the service rejected it")),
  ];
  place.append(
    h("h2", { textContent: `Did this happen: ${named(action.operation)}?` }),
    h("p", { textContent: `${tried} Please look in the service's own records.` }),
    drawRequest(action.arguments),
    from,
    h("label", {}, "Where did you look?", looked),
    small("If you cannot find it, nobody can tell: it may still arrive."),
    h("div", { className: "buttons" }, ...(action.disputed ? [] : sure), button("Nobody can tell", () => settle("nobody can tell"))),
  );
  return place;
}

function drawHeld(id: string, reason: string, from: HTMLElement): HTMLElement {
  const place = h("article", {});
  const end = (): Promise<void> =>
    attempt(place, async () => {
      await act("execution.cancel", { execution_id: id });
      putAway(place);
    });
  place.append(
    h("h2", { textContent: "This conversation is on hold" }),
    h("p", { className: "text", textContent: `${exact(reason)}.` }),
    from,
    small("It does not go on by itself. The visitor gets no more answers. Ending it cannot be undone."),
    h("div", { className: "buttons" }, button("End this conversation", end)),
  );
  return place;
}

function drawLead(lead: Summary, from: HTMLElement): HTMLElement {
  const place = h("article", {});
  const [{ position, payload }, last] = [lead.fields!, lead.actions.at(-1)];
  // It is in this list although something went out. So that was before the visitor said what stands here.
  const before = lead.actions.filter((each) => each.state === "done" && each.touches === "acts outside").at(-1);
  const done = (): Promise<void> =>
    attempt(place, async () => {
      await act("execution.set_aside", { execution_id: lead.id, fields: position });
      putAway(place);
    });
  place.append(
    h("h2", { textContent: before ? "A visitor left something new" : "A visitor left details, and nothing has gone out" }),
    drawFields(payload),
    ...(before ? [h("p", { textContent: `${named(before.operation)}: this was done with what the agent knew before. Look whether it still fits.` })] : []),
    ...(last === undefined || last !== before
      ? [h("p", { textContent: last ? `${named(last.operation)}: ${outcome(last)}` : "The agent has not asked to do anything about it." })]
      : []),
    from,
    small("This is what the agent understood. What the visitor wrote is in the conversation, which stays when you press Done."),
    h("div", { className: "buttons" }, button("Done", done)),
  );
  return place;
}

function drawEmails(emails: Email[]): void {
  const count = emails.length === 1 ? "one email" : `${emails.length} emails. The newest first`;
  $("sent").textContent = emails.length === 0 ? "It has sent nothing." : `It has sent ${count}:`;
  show($("sent-list"), emails.slice(-5).reverse(), (email) => `${email.seq} ${email.committed_at}`, (email) =>
    h(
      "details", {}, h("summary", { textContent: `${time(email.committed_at)} ${title(email.subject)}` }),
      drawRequest({ to: email.to, subject: email.subject, body: email.body }),
    ),
  );
}

// ------------------------------------------------------------------------------- start

async function start(): Promise<void> {
  if (signIn() === null) return signedOut();
  $("signed-out").hidden = true;
  type About = { blueprint: string; model: string | null; test_emails: boolean };
  let about: About;
  try {
    about = await (await request("GET", "/lab/about")).json();
  } catch (error) {
    if (error instanceof NoAnswer) {
      silent(true);
      setTimeout(start, 1000);
    }
    return;
  }
  blueprint = about.blueprint;
  $("agent").textContent = about.model ? `New ones use ${about.model}.` : "New ones use the agent that follows a script.";
  $("emails").hidden = !about.test_emails;
  $("app").hidden = false;
  go(open);
}

$("new").onclick = () => go(null);
$("end").onclick = () => end();
$("form").onsubmit = (event) => {
  event.preventDefault();
  void send();
};
$("text").onkeydown = (event) => {
  const composing = event.isComposing || event.keyCode === 229; // an input method. Safari says so only in the code
  if (event.key === "Enter" && !event.shiftKey && !composing) {
    event.preventDefault();
    void send();
  }
};
$("lose").onclick = () =>
  attempt($("emails"), async () => {
    await request("POST", "/lab/lose");
    notice("The next email will go out, and its answer will get lost.");
  });

window.onhashchange = () => KEY.test(location.hash) && void start();
setInterval(() => !document.hidden && !$("app").hidden && void refresh(), LOOK_AGAIN);
// A hidden page keeps no stream: a browser allows only a few connections, for all its tabs together.
document.onvisibilitychange = () => {
  if ($("app").hidden || open === null) return;
  following?.abort();
  if (!document.hidden) void follow(open);
};
void start();
