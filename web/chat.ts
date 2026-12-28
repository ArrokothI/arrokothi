/**
 * The chat window: what a visitor of a website sees, in a frame on that website.
 *
 * It shows the Kernel's record, as far as that is the visitor's to see. Everything that somebody wrote is put on the
 * page as text: no picture, no link, no HTML. When the chat cannot go on, it shows the message that the builder wrote,
 * and never the reason.
 */
import type { paths } from "./visitors.js";
import { $, button, drawRequest, h, resting, show, small, time } from "./parts.js";
import { text } from "./words.js";

type NameOf<Path> = Path extends `/v1/${infer Name}` ? Name : never;
type Name = NameOf<keyof paths>;
type Post<N extends Name> = paths[`/v1/${N}`]["post"];
type Body<N extends Name> = NonNullable<Post<N>["requestBody"]>["content"]["application/json"];
type Answer<N extends Name> = Post<N>["responses"][200]["content"]["application/json"];
type Conversation = Answer<"execution.inspect">;
type Message = Conversation["messages"][number];
type Action = Conversation["actions"][number];

/** What this browser keeps: the conversation that it can reach, or the request that is to start one. And the greeting
 * that it began with, because a newer version of the agent can have another one. */
type Mine = ({ execution_id: string; token: string } | { request_key: string; text: string }) & { greeting?: string };

const SOON = 1000; // milliseconds until the next look, while something is about to happen
const LATER = 3000; // and while the visitor thinks
const JUST = 10_000; // milliseconds after something new, in which more of it is likely
const LONGEST = 60_000; // that a request waits by itself, when the visitor writes too fast

const key = decodeURIComponent(location.pathname.split("/").at(-1)!);
const website = new URLSearchParams(location.search).get("site") ?? "";
// What the builder chose. The greeting and the questions are those of the agent that a new conversation starts with.
const { message = "", greeting = "" } = document.body.dataset;
const patience = Number(document.body.dataset["patience"]) * 1000; // milliseconds without an answer
const questions = JSON.parse(document.body.dataset["questions"]!) as string[];

// The service lets no other website show this page in a frame. A window of its own is a case for this check: a browser
// from before 2023 does not tell the service about it, and another website could open one and lead a click to the yes.
if (window.top === window) {
  document.body.textContent = "This chat is not set up for this website.";
  throw new Error("the chat belongs in a frame of its website");
}

// ------------------------------------------------------------------------------ asking

let ahead = 0; // milliseconds from the service's clock to the one of this browser, which can be wrong

class NoAnswer extends Error {}
class No extends Error {
  constructor(readonly code: string, readonly wait: number) {
    super(code);
  }
}

async function ask<N extends Name>(name: N, body: Body<N>, token?: string): Promise<Answer<N>> {
  const headers: Record<string, string> = { "Content-Type": "application/json", "Website-Key": key, Website: website };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  let reply: Response;
  let answer: unknown;
  try {
    reply = await fetch(`../v1/${name}`, {
      method: "POST", credentials: "omit", redirect: "error", headers, body: JSON.stringify(body),
    });
    answer = await reply.json();
    ahead = Date.now() - (Date.parse(reply.headers.get("Date") ?? "") || Date.now());
  } catch {
    throw new NoAnswer();
  }
  if (reply.ok) return answer as Answer<N>;
  if (reply.status >= 500) throw new NoAnswer();
  throw new No((answer as { code?: string }).code ?? "", Number(reply.headers.get("Retry-After") ?? 0));
}

/** The same request again, with the same key, until there is an answer. That is safe, however often it arrives. */
async function until<N extends Name>(name: N, body: Body<N>, token?: string): Promise<Answer<N>> {
  for (let pause = 500; ; pause = Math.min(pause * 2, 5000)) {
    try {
      return await ask(name, body, token);
    } catch (error) {
      const wait = error instanceof No && error.code === "too_many" ? error.wait * 1000 : 0;
      if (!(error instanceof NoAnswer) && (wait === 0 || wait > LONGEST)) throw error;
      await new Promise((done) => setTimeout(done, Math.max(pause, wait)));
    }
  }
}

// ----------------------------------------------------------------------------- keeping

const PLACE = `chat ${key}`;
let mine: Mine | null = null;

function recall(): Mine | null {
  try {
    return JSON.parse(localStorage.getItem(PLACE) ?? "null") as Mine | null;
  } catch {
    return null; // the browser keeps nothing for a page in a frame
  }
}

/** Keep it for the website's next page. Where a browser forbids that, it lasts as long as this window. */
function keep(what: Mine | null): void {
  mine = what;
  try {
    if (what === null) localStorage.removeItem(PLACE);
    else localStorage.setItem(PLACE, JSON.stringify(what));
  } catch {
    // as above
  }
}

// ----------------------------------------------------------------------------- drawing

const rest = resting($("log"));
let messages: Message[] = [];
let actions: Action[] = [];
let state: Conversation["state"] | null = null;
let sending = ""; // the visitor's words, until it is confirmed that they arrived
let heard = Date.now(); // when there was something new for the last time
let refused = false; // no conversation can be started or reached now

const over = (): boolean => state !== null && ["COMPLETED", "FAILED", "CANCELLED"].includes(state);
const works = (at: typeof state): boolean => at === "READY" || at === "RUNNING"; // on something, or will soon
const writing = (): boolean => sending !== "" || works(state);
/** The visitor waits, and is told so. While an action waits for somebody else, the conversation goes on. */
const waits = (): boolean => writing() || (mine !== null && state === null);
/** The visitor has waited for so long that they should read what else they can do. The reason makes no difference. It
 * counts from their first message without an answer. If they all have one, the last news counts. */
function tooLong(): boolean {
  const first = messages[messages.map((each) => each.who).lastIndexOf("agent") + 1];
  return waits() && Date.now() - (first ? Date.parse(first.accepted_at) + ahead : heard) > patience;
}

type Entry = { position: number; key: string; draw: () => HTMLElement };

function draw(): void {
  const log = $("log");
  const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
  const entries: Entry[] = [
    ...messages.map((each) => ({
      position: each.position, key: `${each.position}`,
      draw: () => said(each.who === "visitor" ? "you" : "agent", text(each.payload), time(each.accepted_at)),
    })),
    ...actions.map((each) => ({
      position: each.position, key: `${each.position} ${each.state} ${each.asked?.request_hash ?? ""}`,
      draw: () => drawAction(each),
    })),
  ];
  const greeted = mine === null ? greeting : (mine.greeting ?? "");
  if (greeted !== "") entries.push({ position: -1, key: `greeting ${greeted}`, draw: () => said("agent", greeted) });
  if (mine === null && sending === "" && questions.length > 0) {
    entries.push({ position: Infinity, key: "questions", draw: drawQuestions });
  }
  if (sending !== "") {
    entries.push({
      position: Infinity, key: `sending ${sending}`,
      draw: () => {
        const node = said("you", sending, "Sending…");
        node.classList.add("unconfirmed");
        return node;
      },
    });
  }
  const keys = [...log.children].map((child) => (child as HTMLElement).dataset["key"]);
  show(log, entries.sort((a, b) => a.position - b.position), (each) => each.key, (each) => each.draw());
  const now = [...log.children] as HTMLElement[];
  if (now.length !== keys.length || now.some((child, i) => child.dataset["key"] !== keys[i])) {
    const fresh = now.filter((child) => !keys.includes(child.dataset["key"]));
    const question = fresh.find((child) => child.querySelector("button"));
    if (question) log.scrollTop = question.offsetTop; // whoever is asked reads from the first line
    else if (atEnd || fresh.some((child) => child.classList.contains("unconfirmed"))) log.scrollTop = log.scrollHeight;
    rest();
  }

  const sorry = refused || state === "FAILED" || tooLong();
  $("sorry").hidden = !sorry;
  $("sorry").textContent = sorry ? `The chat cannot answer right now. ${message}` : "";
  const finished = over() ? "This conversation is finished." : "";
  $("standing").textContent = sorry ? "" : writing() ? "The assistant is writing…" : waits() ? "One moment…" : finished;
  $("form").hidden = over();
  $("new").hidden = mine === null || !over();
}

function said(who: "you" | "agent", words: string, when?: string): HTMLElement {
  const name = who === "you" ? "You" : "Assistant";
  return h(
    "div", { className: `said ${who}` },
    small(when ? `${name}, ${when}` : name), h("p", { className: "text", textContent: words }),
  );
}

/** What a visitor can ask with one click. It is sent as if they had written it. */
function drawQuestions(): HTMLElement {
  return h("div", { className: "buttons questions" }, ...questions.map((each) => button(each, () => send(each))));
}

/** What became of an action, from the Kernel's record and never from what the agent says. */
const BECAME = {
  waits: "This is not done yet.",
  done: "This is done.",
  "not done": "This was not done.",
  unknown: `We cannot tell whether this arrived. ${message}`,
};

function drawAction(action: Action): HTMLElement {
  const place = h("article", { className: `action ${action.state.replace(" ", "-")}` }, h("h2", { textContent: action.label }));
  const asked = action.asked;
  if (!asked) {
    place.append(h("p", { textContent: BECAME[action.state] }));
    return place;
  }
  const decide = async (approve: boolean): Promise<void> => {
    const buttons = [...place.querySelectorAll("button")];
    buttons.forEach((each) => (each.disabled = true));
    const { execution_id, action_id } = asked.request;
    const decision = { execution_id, action_id, request_hash: asked.request_hash, approve, request_key: crypto.randomUUID() };
    try {
      await until("approval.decide", decision, token());
    } catch (error) {
      if (!(error instanceof No)) throw error; // it was changed or decided meanwhile. The next look shows how it is now
    }
    heard = Date.now(); // so that it looks again soon
    buttons.forEach((each) => (each.disabled = false));
    await look();
  };
  place.append(
    h("p", { textContent: "Please check it. It goes out only if you say yes, exactly as you see it here." }),
    drawRequest(asked.request.arguments),
    h("div", { className: "buttons" }, button("Yes, send exactly this", () => decide(true)), button("No", () => decide(false))),
  );
  return place;
}

// ----------------------------------------------------------------------------- looking

let timer = 0;
let looking = false;
let again = false;

const token = (): string => (mine !== null && "token" in mine ? mine.token : "");
let shown = true; // whether the website shows this window, or has closed it
const visible = (): boolean => !document.hidden && shown;

/** Ask what is new, draw it, and come back soon. */
async function look(): Promise<void> {
  again = true;
  if (looking) return;
  looking = true;
  while (again) {
    again = false;
    if (mine !== null && "token" in mine && visible()) await news(mine);
  }
  looking = false;
  draw();
  clearTimeout(timer);
  if (over() || refused) return;
  timer = setTimeout(() => void look(), waits() || Date.now() - heard < JUST ? SOON : LATER);
}

async function news(of: { execution_id: string; token: string }): Promise<void> {
  let found: Conversation;
  try {
    const after = messages.at(-1)?.position ?? 0;
    found = await ask("execution.inspect", { execution_id: of.execution_id, after }, of.token);
  } catch (error) {
    if (error instanceof No && error.code === "not_found") forget();
    else if (error instanceof No && error.code !== "too_many") refused = true;
    return; // without an answer, it asks again
  }
  if (token() !== of.token) return; // the visitor has started another one
  // An agent that is started again and again goes back and forth between two states, which is no news.
  if (found.messages.length > 0 || (found.state !== state && !(works(found.state) && works(state)))) heard = Date.now();
  [state, actions] = [found.state, found.actions];
  messages.push(...found.messages);
  again ||= found.messages.length > 0; // there may be more
}

/** The conversation cannot be reached any more, or the visitor wants another one. */
function forget(): void {
  keep(null);
  [messages, actions, state, refused] = [[], [], null, false];
  draw();
}

// ----------------------------------------------------------------------------- sending

type First = { request_key: string; text: string; greeting?: string };

async function start(first: First): Promise<void> {
  keep(first); // before it is sent, so that the website's next page repeats it, and starts no second conversation
  const made = await until("execution.create", { request_key: first.request_key, text: first.text });
  keep({ execution_id: made.execution_id, token: made.visitor_token, greeting: first.greeting });
}

async function send(words: string, first?: First): Promise<void> {
  const box = $<HTMLTextAreaElement>("text");
  mine ??= recall(); // somebody may have begun in another tab
  [sending, refused, heard] = [words, false, Date.now()];
  draw();
  const slow = setInterval(draw, SOON); // says it if nothing answers for long
  try {
    if (mine !== null && "token" in mine) {
      const input = { execution_id: mine.execution_id, request_key: crypto.randomUUID(), text: words };
      await until("execution.send_input", input, mine.token);
    } else {
      await start(first ?? { request_key: crypto.randomUUID(), text: words, greeting });
    }
  } catch (error) {
    if (!(error instanceof No)) throw error;
    if (!token()) keep(null);
    refused = error.code !== "ended" && error.code !== "invalid";
    box.value = [words, box.value].filter(Boolean).join("\n");
  } finally {
    clearInterval(slow);
    sending = "";
  }
  await look();
}

$("form").onsubmit = (event) => {
  event.preventDefault();
  const box = $<HTMLTextAreaElement>("text");
  const words = box.value;
  if (words.trim() === "" || sending !== "") return; // one at a time, so that they arrive in their order
  box.value = "";
  void send(words);
};
$("text").onkeydown = (event) => {
  const composing = event.isComposing || event.keyCode === 229; // an input method. Safari says so only in the code
  if (event.key === "Enter" && !event.shiftKey && !composing) {
    event.preventDefault();
    $<HTMLFormElement>("form").requestSubmit();
  }
};
$("new").onclick = () => {
  forget();
  $("text").focus();
};
document.onvisibilitychange = () => void (visible() && look());
new IntersectionObserver((changes) => {
  shown = changes.at(-1)!.isIntersecting;
  if (visible()) void look();
}).observe(document.body);

mine = recall();
if (mine !== null && "request_key" in mine) void send(mine.text, mine); // the last page was left before the answer
else void look();
$<HTMLButtonElement>("send").disabled = false; // on a slow connection, the window is there before this script
$("text").focus();
