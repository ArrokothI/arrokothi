/**
 * One conversation on the screen: the owner's chat, and the chat in which a builder tries a draft.
 *
 * It shows the Kernel's record and nothing else. Everything that somebody wrote is put on the page as text, never as
 * HTML.
 */
import { Refusal, act, notice, request, why } from "./ask.js";
import { drawRequest, h, show, small, time } from "./parts.js";
import { type Action, type Entry, type Execution, events, exact, fieldsOf, outcome, timeline } from "./words.js";

export const LOOK_AGAIN = 2000; // milliseconds, for everything that has no stream

export const named = (operation: string): string => operation.replaceAll("_", " ");
export const isLive = (each: { state: string }): boolean => ["READY", "RUNNING", "WAITING"].includes(each.state);

type Place = { log: HTMLElement; text: HTMLTextAreaElement; send: HTMLButtonElement };
type Does = {
  begin: (words: string) => Promise<string>; // begin a conversation with these words, and return its id
  entry: (entry: Entry) => HTMLElement;
  first?: () => Entry[]; // what stands above the first message
  around: () => void; // draw what stands around the conversation
  refresh: () => Promise<void>; // ask for the record again
};

export class Talk {
  id: string | null = null; // the conversation on the screen. Null is a new one
  record: Execution | null = null; // what the Kernel last said about it
  private sending: { to: string | null; at: string; words: string } | null = null; // a message that is not confirmed yet
  private following: AbortController | null = null;
  private turn = 0; // of the pages of this chat: a late answer belongs to an earlier one

  constructor(private readonly place: Place, private readonly does: Does) {}

  /** Whether a message to the conversation on the screen is not confirmed yet. */
  get unconfirmed(): boolean {
    return this.sending !== null && this.sending.to === this.id;
  }

  draw(): void {
    const { log, send } = this.place;
    const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
    const entries: Entry[] = [...(this.does.first?.() ?? []), ...(this.record === null ? [] : timeline(this.record))];
    const { sending, unconfirmed } = this;
    if (sending !== null && unconfirmed) entries.push({ who: "you", position: -1, at: sending.at, text: sending.words });
    const key = (entry: Entry): string =>
      entry.who === "record" ? JSON.stringify(entry.action) : `${entry.who} ${entry.who === "greeting" ? entry.text : entry.position}`;
    show(log, entries, key, this.does.entry);
    log.lastElementChild?.classList.toggle("unconfirmed", unconfirmed);
    send.disabled = sending !== null;
    this.does.around(); // its words take room from the log
    if (atEnd) log.scrollTop = log.scrollHeight;
  }

  /** Show a conversation, or an empty chat for a new one. */
  go(id: string | null): void {
    this.id = id;
    this.record = null;
    this.turn++;
    this.quiet();
    this.place.log.replaceChildren();
    this.draw();
    void this.does.refresh();
    this.listen();
  }

  /** Stop following the stream: the page is hidden, or shows something else. */
  quiet(): void {
    this.following?.abort();
  }

  listen(): void {
    this.quiet();
    if (this.id !== null) void this.follow(this.id);
  }

  /** Ask for the record again whenever the stream of the conversation has news. */
  private async follow(id: string): Promise<void> {
    const mine = (this.following = new AbortController());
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
          if (found.events.length > 0) void this.does.refresh();
        }
      } catch (error) {
        if (error instanceof Refusal) return;
      }
      await new Promise((done) => setTimeout(done, LOOK_AGAIN)); // the program has gone away. Go on where we were
    }
  }

  async send(words = this.place.text.value): Promise<void> {
    const box = this.place.text;
    if (this.sending !== null || words.trim() === "") return;
    const [to, turn] = [this.id, this.turn];
    this.sending = { to, at: new Date().toISOString(), words };
    box.value = "";
    notice("");
    this.draw();
    try {
      if (to === null) {
        const made = await this.does.begin(words);
        this.sending = null;
        if (this.turn === turn) this.go(made);
      } else {
        await act("execution.send_input", { execution_id: to, payload: { text: words } });
      }
    } catch (error) {
      notice(`Not sent: ${why(error)}`);
      box.value = [words, box.value].filter(Boolean).join("\n");
    }
    this.sending = null;
    await this.does.refresh();
  }
}

/** Do this when somebody presses Enter in a text. With Shift, it is a new line. */
export function onEnter(text: HTMLTextAreaElement, doing: () => unknown): void {
  text.onkeydown = (event) => {
    const composing = event.isComposing || event.keyCode === 229; // an input method. Safari says so only in the code
    if (event.key === "Enter" && !event.shiftKey && !composing) {
      event.preventDefault();
      doing();
    }
  };
}

/** Send with the button, and with Enter. */
export function sends(form: HTMLElement, text: HTMLTextAreaElement, send: () => unknown): void {
  form.onsubmit = (event) => {
    event.preventDefault();
    send();
  };
  onEnter(text, send);
}

/**
 * What was said or done, for the person who runs the agent. `visitor` is who wrote the visitor's messages. In a
 * preview, `asks` draws what stands beside an action that waits for a yes.
 */
export function drawEntry(entry: Entry, visitor: string, asks?: (action: Action) => HTMLElement): HTMLElement {
  if (entry.who === "fields") {
    return h("div", { className: "action noted" }, small("What the agent has understood so far"), drawFields(entry.payload));
  }
  if (entry.who === "greeting") {
    return h("div", { className: "said agent" }, small("The chat begins with"), h("p", { className: "text", textContent: entry.text }));
  }
  if (entry.who !== "record") {
    return h(
      "div", { className: `said ${entry.who}` },
      small(`${entry.who === "you" ? visitor : "The agent"}, ${time(entry.at)}`),
      h("p", { className: "text", textContent: entry.text }),
    );
  }
  const action = entry.action;
  const waits = asks !== undefined && action.disposition === "waiting for approval";
  const note = action.evidence.at(-1)?.note;
  const more = h("details", { open: waits }, h("summary", { textContent: "Show the request" }), drawRequest(action.arguments));
  if (note) more.append(small(`Last report: ${exact(note)}`));
  return h(
    "div", { className: `action ${action.state.replace(" ", "-")}` },
    small("From the record, not from the agent"),
    h("p", {}, h("b", { textContent: `${named(action.operation)}: ` }), outcome(action)),
    more,
    ...(waits ? [asks(action)] : []),
  );
}

export function drawFields(payload: unknown): HTMLElement {
  const rows = fieldsOf(payload).flatMap(({ name, value }) => [
    h("dt", { textContent: exact(name) }),
    value === null ? h("dd", { className: "who", textContent: "not given" }) : h("dd", { textContent: exact(value) }),
  ]);
  return h("dl", { className: "fields" }, ...rows);
}

/** What a model has cost in a conversation, or nothing if none was called. */
export const cost = (record: Execution | null): string =>
  record?.model ? `${record.model.name ?? "The model"}, calls: ${record.model.calls}, counted as ${record.model.charged}` : "";

const REST = 700; // milliseconds in which a second click is no answer

/** Let a button ask `question` on itself before it does something for good. Returns how to take the question back. */
export function sure(self: HTMLButtonElement, label: string, question: string, doing: () => Promise<void>): () => void {
  let asking = 0;
  const reset = (): void => {
    clearTimeout(asking);
    self.textContent = label;
    self.disabled = false;
  };
  self.onclick = async () => {
    clearTimeout(asking);
    if (self.textContent === question) {
      await doing();
      return reset();
    }
    self.textContent = question;
    self.disabled = true; // the second half of a double click is no answer
    asking = setTimeout(() => {
      self.disabled = false;
      asking = setTimeout(reset, 4000);
    }, REST);
  };
  reset();
  return reset;
}
