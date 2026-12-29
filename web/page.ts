/**
 * The page of `arrokothi serve`: a chat to try the agent, the inbox of the person who says yes or no, and the form in
 * which a person builds agents (agents.ts).
 *
 * It shows the Kernel's record and nothing else. After every change it asks for the record again and draws what
 * changed. Everything that somebody wrote is put on the page as text, never as HTML.
 */
import { builder } from "./agents.js";
import { type Answer, KEY, NoAnswer, act, ask, attempt as tryTo, notice, refreshing, request, signIn, signedOut, silent } from "./ask.js";
import { $, button, drawRequest, h, resting, show, small, time } from "./parts.js";
import { LOOK_AGAIN, Talk, cost, drawEntry, drawFields, isLive, named, sends, sure } from "./talk.js";
import { WIZARD } from "./wizard.js";
import { type Action, type ActionState, type Execution, type Summary } from "./words.js";
import { brief, exact, fromWebsite, outcome, standing, text } from "./words.js";

type Approval = Answer<"approval.list">["approvals"][number];
type Email = { seq: number; committed_at: string; to: string; subject: string; body: string };

const MOST = 10; // conversations of one kind in the inbox at the same time, such as those on hold
const QUIET = 5 * 60_000; // milliseconds without news, after which somebody should look at a lead that nobody got
const LEADS = 100; // of them that one look asks for

const title = (payload: unknown): string => [...text(payload).replace(/\s+/g, " ")].slice(0, 70).join("") || "(nothing)";

// ------------------------------------------------------------------------------- state

let blueprint = "";
let built = new Map<string, string>(); // the names of the agents that somebody built here
let uncertain: string[] = []; // the conversations in the inbox with a result that nobody knows
let onHold: string[] = []; // and those that go no further
let left: string[] = []; // and those with details that nothing has passed on

/** The name of the agent in a conversation, if somebody built it here. A version is called after its blueprint. */
const agentOf = (each: { blueprint: string }): string | undefined => built.get(each.blueprint.split("@")[0]!);

/** Ask for everything about the conversations, and draw it. */
const refresh = refreshing(load);
const attempt = (place: HTMLElement, doing: () => Promise<unknown>): Promise<void> => tryTo(place, doing, refresh);

async function load(): Promise<void> {
  const shown = chat.id;
  const list = await ask("execution.list", { limit: 30 }); // alone, because the program may be down
  const [{ blueprints }, unknown, held, undelivered, waiting, found, emails] = await Promise.all([
    ask("blueprint.list", {}),
    some(uncertain, { unknown: true }),
    some(onHold, { held: true }),
    ask("execution.list", { limit: LEADS, undelivered: true }),
    ask("approval.list", {}),
    shown === null ? null : ask("execution.inspect", { execution_id: shown }),
    $("emails").hidden ? null : request("GET", "/lab/emails").then((reply) => reply.json() as Promise<{ emails: Email[] }>),
  ]);
  built = new Map(blueprints.map((each) => [each.blueprint, each.name]));
  uncertain = unknown.records.filter((each) => each.actions.some(isUncertain)).map((each) => each.id);
  onHold = held.records.filter((each) => each.held).map((each) => each.id);
  const leads = undelivered.executions.filter(isLeft);
  const now = [...leads.filter(({ id }) => left.includes(id)), ...leads.filter(({ id }) => !left.includes(id))].slice(0, MOST);
  left = now.map((each) => each.id);
  const more = unknown.more || held.more || leads.length > MOST || undelivered.executions.length === LEADS;
  const about = new Map([...now, ...list.executions].map((each) => [each.id, { words: title(each.first_input), agent: agentOf(each) }]));
  drawList(list.executions.filter((each) => !each.blueprint.startsWith(WIZARD))); // nobody talks there
  drawInbox(waiting.approvals, unknown.records, held.records, now, about, more);
  if (emails) drawEmails(emails.emails);
  if (shown === chat.id) {
    chat.record = found;
    chat.draw();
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

const chat: Talk = new Talk(
  { log: $("log"), text: $("text"), send: $("send") },
  {
    begin: async (words) => (await act("execution.create", { blueprint, payload: { text: words } })).execution_id,
    entry: (entry) => drawEntry(entry, chat.record !== null && fromWebsite(chat.record) ? "The visitor" : "You, as a visitor"),
    around: drawAround,
    refresh,
  },
);

function drawList(summaries: Summary[]): void {
  $("new").setAttribute("aria-current", String(chat.id === null));
  show(
    $("list"), summaries,
    (summary) => JSON.stringify([summary.id, brief(summary), agentOf(summary), summary.id === chat.id]),
    (summary) => {
      const item = button("", () => go(summary.id));
      item.setAttribute("aria-current", String(summary.id === chat.id));
      const [agent, state] = [agentOf(summary), brief(summary)];
      item.append(h("b", { textContent: title(summary.first_input) }), h("span", { textContent: agent ? `${agent}: ${state}` : state }));
      return item;
    },
  );
}

function drawAround(): void {
  const { id, record, unconfirmed } = chat;
  const live = record === null || isLive(record);
  const first = id === null && !unconfirmed
    ? "Write the first message, as a visitor of the website would. The built-in example answers here. You try your own agents under “Agents”." : "";
  $("standing").textContent = record === null ? first : standing(record);
  $("cost").textContent = cost(record);
  $("end").hidden = record === null || !live;
  $("form").hidden = !live || Boolean(record?.held) || (record !== null && fromWebsite(record)); // it is the visitor's
  const example = id === null ? "Hello, I am Zoe. I need a new website." : "Your next message, as the visitor";
  $<HTMLTextAreaElement>("text").placeholder = example;
}

/** Open a conversation, or an empty chat for a new one. */
function go(id: string | null): void {
  notice("");
  calm();
  chat.go(id);
  if (id === null) $("text").focus();
}

const calm = sure($("end"), "End", "End it for good?", async () => {
  const id = chat.id;
  if (id !== null) await attempt($("end").parentElement!, () => act("execution.cancel", { execution_id: id }));
});

// ------------------------------------------------------------------------------- inbox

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

type About = Map<string, { words: string; agent: string | undefined }>; // conversations: how each began, and with whom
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
  approvals: Approval[], unknown: Execution[], held: Execution[], leads: Summary[], about: About, more: boolean,
): void {
  const from = (id: string): HTMLElement => {
    const { words, agent } = about.get(id) ?? { words: "Show it" };
    return h("p", { className: "who" }, "From the conversation ", button(words, () => go(id), "link"), agent ? ` with ${agent}` : "");
  };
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
  const count = items.length > 0 ? `(${items.length}${more ? "+" : ""}) ` : "";
  document.title = `${count}ArrokothI`;
  $("waits").textContent = count;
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

const agents = builder();
let building = false; // whether the screen shows the agents, and not the conversations

/** Show the conversations and the inbox, or the agents. Only what is on the screen follows a stream. */
function turnTo(theAgents: boolean): void {
  building = theAgents;
  localStorage.setItem("view", building ? "agents" : "conversations"); // with which this browser begins the next time
  for (const id of ["chats", "chat", "inbox"]) $(id).hidden = building;
  for (const id of ["agents", "agent", "try"]) $(id).hidden = !building;
  $("to-chats").setAttribute("aria-pressed", String(!building));
  $("to-agents").setAttribute("aria-pressed", String(building));
  notice("");
  follow();
  if (building) agents.look();
}

/** A hidden page keeps no stream: a browser allows only a few connections, for all its tabs together. */
function follow(): void {
  chat.quiet();
  agents.quiet();
  if (document.hidden || $("app").hidden) return;
  if (building) agents.listen();
  else chat.listen();
}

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
  $("lab").textContent = `With the built-in example, which ${about.model ? `uses ${about.model}` : "follows a script"}`;
  $("emails").hidden = !about.test_emails;
  $("app").hidden = false;
  go(chat.id);
  turnTo(localStorage.getItem("view") !== "conversations");
}

$("new").onclick = () => go(null);
$("to-chats").onclick = () => turnTo(false);
$("to-agents").onclick = () => turnTo(true);
sends($("form"), $("text"), () => chat.send());
$("lose").onclick = () =>
  attempt($("emails"), async () => {
    await request("POST", "/lab/lose");
    notice("The next email will go out, and its answer will get lost.");
  });

window.onhashchange = () => KEY.test(location.hash) && void start();
setInterval(() => {
  if (document.hidden || $("app").hidden) return;
  void refresh(); // also while the inbox is not on the screen, because its number is
  if (building) agents.look();
}, LOOK_AGAIN);
document.onvisibilitychange = follow;
void start();
