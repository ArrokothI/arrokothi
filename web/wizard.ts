/**
 * The wizard: a conversation in which a model sets up the agent. The person says what the agent should do. In each
 * round, the model changes the settings, and asks for what is missing. Once it has no more questions, it finds the agent
 * good enough to begin with.
 *
 * The program runs a round like an agent, so it can be stopped, and what it costs is on the record. What comes of it is
 * a list of calls. The page makes them at once: visitors get nothing of it before a person publishes the agent, and that
 * person sees everything that has changed, and can take the last round back.
 */
import { type Call, back, changes, names } from "./changes.js";
import { type Blueprint, type Workspace, isBlank, label } from "./form.js";
import { button, h, resting, show, small } from "./parts.js";
import { cost, isLive, onEnter, sends } from "./talk.js";
import { type Execution, standing } from "./words.js";

/** The execution layer calls each version of the wizard by a name that begins like this. */
export const WIZARD = "wizard@";

type Asked = { question: string; about: string }; // `about` is for the wizard: what the answer belongs to
type Answered = Asked & { answer: string };
/** `added` and `removed` are sentences of the instructions. `left` had no room, and `cannot` is not possible. */
type Result = {
  calls: Call[]; added: string[]; removed: string[]; left: string[]; cannot: string[]; say: string; ask: Asked[]; enough: boolean;
};
/** What came of a call: what stands in that part of the agent since, or why the program has refused it. */
export type Made = { left: unknown } | { refused: string };

type Round = {
  said: string; answers: Answered[]; // what the person wrote
  run: string; // the Execution that reads it
  result?: Result; made?: Made[]; cost?: string; // once it is there, and its calls are made
  undone?: string[]; // the person has taken it back, except for this
};
/** What this tab remembers, so that everything is still there when the page is loaded again. */
type Kept = {
  rounds: Round[];
  later: boolean; // whether the agent had something in it when this conversation began
  text: string; answers: string[]; // what the person is writing now
};

type Does = {
  /** Begin a round, and return its Execution. Null: the wizard of a new agent goes on with it. */
  begin: (said: string, answers: (Answered & { earlier: boolean })[]) => Promise<string | null>;
  stop: (run: string) => Promise<unknown>;
  make: (calls: Call[]) => Promise<Made[]>;
  attempt: (place: HTMLElement, doing: () => Promise<unknown>) => Promise<void>;
  turn: (view: "settings" | "publish") => void;
  byHand?: () => void; // for a new agent: the person wants to do it without the wizard
};

const FIRST = "What should your agent do? Tell me in your own words, in any language: what your business does, what visitors want "
  + "from it, what the agent has to know, such as prices and opening hours, and what you want to know from a visitor. I set it "
  + "up, and then I ask you for what is missing.";
const LATER = "What should be different? Tell me in your own words, in any language. I change it in the settings, and what you do "
  + "not name stays as it is.";
const EXAMPLE = "For example: We repair bicycles in the old town, Tuesday to Saturday from 10 to 18. A check-up costs 45 euros. The "
  + "chat should answer questions and take requests for repairs. We need to know what is wrong with the bicycle.";

const nameOf = (blueprint: string | null): string => `chat ${blueprint ?? "new"}`;

/** The conversation about this agent begins with these words, once it is on the screen. */
export function prepare(blueprint: string, text: string): void {
  sessionStorage.setItem(nameOf(blueprint), JSON.stringify({ rounds: [], later: false, text, answers: [] } satisfies Kept));
}

const paragraph = (words: string, className = ""): HTMLElement => h("p", { className, textContent: words });
const list = (words: string, items: string[]): HTMLElement[] =>
  items.length === 0 ? [] : [paragraph(words), h("ul", {}, ...items.map((item) => h("li", { textContent: item })))];

export class Wizard {
  readonly node: HTMLElement;
  private readonly kept: Kept;
  private readonly log = h("div", { className: "log", role: "log", ariaLabel: "Building the agent", tabIndex: 0 });
  private readonly text = h("textarea", { ariaLabel: "What you say to the wizard", maxLength: 10_000 });
  private readonly go = h("button", { textContent: "Send" });
  private readonly rest: () => void;
  private sending: Answered[] | null = null; // the answers of a round that the program does not know yet
  private making = false; // whether calls are on their way
  private record: Execution | null = null; // of the round that is running
  private trouble = ""; // why the last round has brought nothing
  private provider: string | null = null; // whose key is missing
  private blank = true; // whether the agent has nothing in it yet
  private follow = false; // whether the person waits here for what comes
  private drawn = "";

  constructor(private readonly blueprint: string | null, private readonly does: Does) {
    const kept = JSON.parse(sessionStorage.getItem(nameOf(blueprint)) ?? "null") as Kept | null;
    this.kept = kept ?? { rounds: [], later: false, text: "", answers: [] };
    this.text.value = this.kept.text;
    this.text.oninput = () => this.keep({ text: this.text.value });
    const form = h("form", {}, this.text, this.go);
    const byHand = does.byHand;
    this.node = h("div", { className: "building" }, this.log, form);
    if (byHand) this.node.append(h("p", { className: "who" }, "Or do it without me: ", button("Fill in the settings yourself", byHand, "link")));
    sends(form, this.text, () => this.send());
    this.rest = resting(this.log);
  }

  private keep(more: Partial<Kept>): void {
    sessionStorage.setItem(nameOf(this.blueprint), JSON.stringify(Object.assign(this.kept, more)));
  }

  /** Whether anything was said here. */
  get begun(): boolean {
    return this.kept.rounds.length > 0;
  }

  /** The round whose end is not known yet, or whose calls are not made yet. */
  get running(): string | null {
    const last = this.kept.rounds.at(-1);
    return last && !last.made ? last.run : null;
  }

  /** Whether the wizard may change something now. Until it is done, the rest of the form keeps still. */
  get busy(): boolean {
    return this.sending !== null || this.making || this.running !== null;
  }

  focus(): void {
    (this.log.querySelector("textarea") ?? this.text).focus();
  }

  /** The conversation has come on the screen. */
  shown(): void {
    this.log.scrollTop = this.log.scrollHeight;
  }

  // ------------------------------------------------------------------------- one round

  async send(): Promise<void> {
    if (this.busy || this.provider !== null) return;
    const { rounds, answers } = this.kept;
    const said = this.text.value.trim();
    const open = (rounds.at(-1)?.result?.ask ?? []).map((each, i) => ({ ...each, answer: (answers[i] ?? "").trim() }));
    if (!said && !open.some((each) => each.answer)) return this.text.focus();
    const earlier = rounds.flatMap((each) => each.answers);
    [this.sending, this.trouble, this.follow] = [open, "", true];
    this.draw();
    await this.does.attempt(this.node, async () => {
      try {
        const run = await this.does.begin(said, [
          ...earlier.map((each) => ({ ...each, earlier: true })), ...open.map((each) => ({ ...each, earlier: false })),
        ]);
        this.record = null;
        this.follow &&= run !== null; // or else the person goes on in the chat of the new agent
        this.text.value = "";
        this.keep({
          rounds: run === null ? [] : [...rounds, { said, answers: open, run }], later: rounds.length > 0 ? this.kept.later : !this.blank,
          text: "", answers: [],
        });
      } finally {
        this.sending = null;
        this.draw();
      }
    });
  }

  /** What the program says about the round that is `running`. Null: it does not know it any more. */
  hear(record: Execution | null): void {
    this.record = record;
    if (record === null) this.giveBack("The program does not know this round any more.");
    else if (record.state === "FAILED") this.giveBack(`That did not work: ${(record.result as { reason: string }).reason}.`);
    else if (!isLive(record) && record.state !== "COMPLETED") this.giveBack("Stopped. Nothing has changed.");
    else if (record.state === "COMPLETED" && !this.making) void this.arrive(record);
  }

  /** Nothing came of a round, so the person can say the same again, or something else. */
  private giveBack(why: string): void {
    const { said, answers } = this.kept.rounds.pop()!;
    this.text.value = [said, this.text.value].filter(Boolean).join("\n");
    this.trouble = `${why} What you wrote is still here.`;
    this.keep({ text: this.text.value, answers: answers.map((each) => each.answer) });
  }

  private async arrive(record: Execution): Promise<void> {
    const [round, result] = [this.kept.rounds.at(-1)!, record.result as Result];
    const made = await this.make(result.calls);
    Object.assign(round, { result, made, cost: cost(record) });
    this.keep({});
    this.draw();
  }

  private async make(calls: Call[]): Promise<Made[]> {
    this.making = true;
    try {
      return await this.does.make(calls);
    } finally {
      this.making = false;
    }
  }

  /** Take back what the last round has changed. What somebody has changed since stays. */
  private async undo(round: Round): Promise<void> {
    const done = round.result!.calls.flatMap((call, i) => {
      const made = round.made![i]!;
      return "left" in made ? [back(call, made.left)] : [];
    });
    await this.does.attempt(this.log, async () => {
      const made = await this.make(done);
      round.undone = done.filter((_, i) => "refused" in made[i]!).map(names);
      this.keep({});
      this.draw();
    });
  }

  // ------------------------------------------------------------------- what is on the screen

  /** `agent` is null for a new one, which does not exist yet. */
  update(agent: Blueprint | null, there: Workspace | null): void {
    const model = there?.models.find((each) => each.name === there.defaults.model.name);
    this.provider = model && !model.key_stored ? model.provider : null;
    this.blank = agent === null || isBlank(agent);
    this.draw();
  }

  private draw(): void {
    const { busy, record, sending, trouble, provider, running, kept: { rounds, later } } = this;
    const last = rounds.at(-1);
    const first = (begun(rounds) ? later : !this.blank) ? LATER : FIRST;
    const waits = record?.held ? `On hold: ${record.held}.` : record?.model?.no_answer ? standing(record) : "Thinking…";
    type Item = { key: string; draw: () => HTMLElement };
    const items: Item[] = [
      { key: `first ${first}`, draw: () => this.says(paragraph(first)) },
      ...rounds.flatMap((round): Item[] => [
        { key: `you ${round.run}`, draw: () => said(round.said, round.answers) },
        ...(round.made ? [{
          key: JSON.stringify([round.run, round === last && !busy, round.undone]), draw: () => this.drawResult(round, round === last && !busy),
        }] : []),
      ]),
      ...(sending ? [{ key: "you", draw: () => said(this.text.value.trim(), sending) }] : []),
      ...(busy ? [{ key: JSON.stringify([waits, running]), draw: () => this.drawWait(waits, running) }] : []),
      ...(trouble ? [{ key: `trouble ${trouble}`, draw: () => this.says(paragraph(trouble, "trouble")) }] : []),
      ...(provider ? [{ key: `key ${provider}`, draw: () => this.says(paragraph("I need a model to think with, and there is no key for it yet."), needsKey(provider)) }] : []),
    ];
    this.go.disabled = busy || provider !== null;
    const open = !busy && Boolean(last?.result?.ask.length);
    this.text.rows = begun(rounds) || !this.blank ? 3 : 7;
    this.text.placeholder = open ? "Or write everything here, also what should be different" : begun(rounds) || !this.blank
      ? "What should be different?" : EXAMPLE;
    const drawn = JSON.stringify([items.map((each) => each.key), this.blank]);
    if (drawn === this.drawn) return;
    if (this.drawn !== "") this.rest(); // a click was meant for what stood there before
    this.drawn = drawn;
    show(this.log, items, (each) => each.key, (each) => each.draw());
    this.shown();
    const at = document.activeElement;
    if (!busy && this.follow && (at === null || at === document.body || (this.node.contains(at) && !this.text.value))) this.focus();
    this.follow &&= busy;
  }

  private says(...what: Node[]): HTMLElement {
    return h("div", { className: "said agent" }, small("The wizard"), ...what);
  }

  private drawWait(words: string, run: string | null): HTMLElement {
    const stop = button("Stop", () => this.does.attempt(this.log, () => this.does.stop(run!)));
    return this.says(paragraph(words), ...(run === null ? [] : [h("div", { className: "buttons" }, stop)]));
  }

  /** What came of a round. If it is the last one, the person can go on from there. */
  private drawResult(round: Round, last: boolean): HTMLElement {
    const { result, made, undone, cost } = round as Required<Round>;
    const { calls, added, removed, left, cannot, say, ask, enough } = result;
    const done = calls.filter((_, i) => "left" in made[i]!);
    const refused = calls.flatMap((call, i) => {
      const it = made[i]!;
      return "refused" in it ? [`${names(call)}: ${it.refused}`] : [];
    });
    const all = changes(done, added, removed);
    const place = this.says(...(say ? [paragraph(say, "text")] : []));
    if (all.length > 0) {
      place.append(
        paragraph(undone ? "You have taken this back:" : "This is in the settings now:"),
        h("dl", { className: undone ? "changes undone" : "changes" }, ...all.flatMap(({ what, now, gone }) => [
          h("dt", { textContent: what }),
          h("dd", {}, ...gone.map((each) => h("del", { textContent: each })), ...now.map((each) => h("div", { textContent: each }))),
        ])),
      );
      if (last && !undone) {
        place.append(h(
          "div", { className: "buttons" }, button("Undo these changes", () => this.undo(round)),
          small("Visitors get them once you publish the agent."),
        ));
      }
    } else if (!this.blank) place.append(paragraph("Nothing has changed in the settings."));
    place.append(
      ...list("This stays as it is now, because somebody has changed it since:", undone ?? []), ...list("This did not work:", refused),
      ...list("This is not in the settings:", left), ...list("This is not possible:", cannot),
    );
    if (ask.length > 0) place.append(...(last ? this.drawQuestions(ask) : [h("ol", {}, ...ask.map((each) => h("li", { textContent: each.question })))]));
    else if (last && !this.blank) {
      place.append(
        paragraph(`${enough ? "I think this is good enough to begin with, and I have no more questions." : "I have asked all my questions."} `
          + "Now write to the agent under “Try it”, as a visitor would. If something is not right, tell me here."),
        h(
          "div", { className: "buttons" }, button("Look at the settings", () => this.does.turn("settings")),
          button("Go on to publishing", () => this.does.turn("publish")),
        ),
      );
    }
    if (cost) place.append(small(cost));
    return place;
  }

  private drawQuestions(ask: Asked[]): HTMLElement[] {
    const boxes = ask.map((_, i) => {
      const box = h("textarea", { rows: 1, maxLength: 2000, value: this.kept.answers[i] ?? "" });
      box.oninput = () => this.keep({ answers: boxes.map((each) => each.value) });
      onEnter(box, () => (i + 1 < boxes.length ? boxes[i + 1]!.focus() : this.send()));
      return box;
    });
    return [
      paragraph(ask.length > 1 ? "I still have these questions. Answer what you like, and leave out the rest:" : "I still have a question:"),
      ...ask.map((each, i) => label(ask.length > 1 ? `${i + 1}. ${each.question}` : each.question, boxes[i]!)),
    ];
  }
}

const begun = (rounds: Round[]): boolean => rounds.length > 0;

/** What the person has written in a round. */
function said(words: string, answers: Answered[]): HTMLElement {
  return h(
    "div", { className: "said you" }, small("You"),
    ...answers.filter((each) => each.answer).flatMap((each) => [small(each.question), paragraph(each.answer, "text")]),
    ...(words ? [paragraph(words, "text")] : []),
  );
}

export const needsKey = (provider: string): HTMLElement =>
  h("p", { className: "who" }, "To store a key, run this in the terminal: ", h("code", { textContent: `uv run arrokothi key ${provider}` }));
