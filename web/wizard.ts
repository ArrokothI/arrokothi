/**
 * The wizard on an agent's form: a person describes what the agent should do, and a model proposes what to put into the
 * form. The program runs it like an agent, so it can be stopped, and what it costs is on the record.
 *
 * Its result is a list of calls that are ready to be made. The page makes none of them by itself: it shows each one in
 * the part of the form that it would change, and the person decides there.
 */
import { type Body } from "./ask.js";
import { type Blueprint, type Part, type Workspace } from "./form.js";
import { button, h, resting, small } from "./parts.js";
import { cost, isLive } from "./talk.js";
import { type Execution, standing } from "./words.js";

/** The execution layer calls each version of the wizard by a name that begins like this. */
export const WIZARD = "wizard@";

type To<Name extends "blueprint.set_instructions" | "blueprint.set_fields" | "blueprint.add_tool"> = { function: Name; arguments: Body<Name> };
type Call = To<"blueprint.set_instructions"> | To<"blueprint.set_fields"> | To<"blueprint.add_tool">;
type Proposal = { calls: Call[]; cannot: string[]; missing: string[] };
type Draft = Blueprint["draft"];

/** What this tab remembers, so that a proposal is still there when the page is loaded again. */
type Kept = {
  text: string; // the description
  run: string | null; // the Execution that read it last
  open: string[] | null; // the parts of the form whose proposals nobody has decided about. Null: they are not there yet
};

type Does = {
  begin: (text: string) => Promise<string>; // begin a run, and return its Execution
  stop: (run: string) => Promise<unknown>;
  attempt: (place: HTMLElement, doing: () => Promise<unknown>) => Promise<void>;
};

/** The agent as it would be after these calls. Or, with `before`, as it was when they were proposed. */
function after(agent: Blueprint, calls: Call[], before = false): Blueprint {
  const draft: Draft = { ...agent.draft };
  for (const { function: name, arguments: given } of calls) {
    if (name === "blueprint.set_instructions") draft.instructions = (before ? given.replaces : given.text) ?? "";
    if (name === "blueprint.set_fields") draft.fields = ((before ? given.replaces : given.fields) ?? []) as Draft["fields"];
    if (name === "blueprint.add_tool") {
      const { version, at_most, label, tool } = given;
      const use = before ? given.replaces : { name: tool, version: version!, at_most: at_most ?? null, label: label ?? null };
      draft.tools = [...draft.tools.filter((each) => each.name !== tool), ...(use ? [use] : [])];
    }
  }
  return { ...agent, draft };
}

export class Wizard {
  readonly node: HTMLDetailsElement;
  private readonly kept: Kept;
  private readonly text = h("textarea", {
    rows: 5, ariaLabel: "What should the agent do?", maxLength: 10_000,
    placeholder: "For example: We repair bicycles in the old town, Tuesday to Saturday from 10 to 18. A check-up costs 45 euros. "
      + "The chat should answer questions and take requests for repairs. We need to know what is wrong with the bicycle, and "
      + "when they can bring it.",
  });
  private readonly go: HTMLButtonElement;
  private readonly says = h("div", { className: "says", role: "status" });
  private readonly rest = resting(this.says);
  private asking = false; // whether a run is about to begin
  private record: Execution | null = null; // of the run
  private shown = false; // whether its proposal has been put into the form
  private drawn = "";

  constructor(private readonly blueprint: string, open: boolean, private readonly parts: Part[], private readonly does: Does) {
    this.kept = JSON.parse(sessionStorage.getItem(this.name) ?? "null") as Kept | null ?? { text: "", run: null, open: null };
    this.text.value = this.kept.text;
    this.text.oninput = () => this.keep({ text: this.text.value });
    this.go = button("Make a proposal", () => this.begin(), "main");
    this.node = h(
      "details", { className: "part", open: open || this.kept.run !== null },
      h("summary", {}, h("h2", { textContent: "Describe it, and get a first version" })),
      small("A model reads this, and fills in the form below. You see everything before it is stored. Write what the agent has "
        + "to know, such as prices and opening hours, and what you want to know from a visitor."),
      this.text, h("div", { className: "buttons" }, this.go), this.says,
    );
  }

  private get name(): string {
    return `wizard ${this.blueprint}`;
  }

  private keep(more: Partial<Kept>): void {
    sessionStorage.setItem(this.name, JSON.stringify(Object.assign(this.kept, more)));
  }

  focus(): void {
    this.text.focus();
  }

  /** The run whose end is not known yet, if there is one. */
  get running(): string | null {
    return this.record === null || isLive(this.record) ? this.kept.run : null;
  }

  /** Whether a proposal is on its way. Until it is there, the form keeps still. */
  get busy(): boolean {
    return this.asking || this.running !== null;
  }

  private async begin(): Promise<void> {
    if (this.busy) return; // the second half of a double click
    this.asking = true;
    await this.does.attempt(this.node, async () => {
      try {
        const run = await this.does.begin(this.text.value);
        [this.record, this.shown] = [null, false];
        this.keep({ run, open: null });
      } finally {
        this.asking = false;
      }
    });
  }

  /** What the program says about the run that is `running`. Null: it does not know it any more. */
  hear(record: Execution | null): void {
    if (record === null) this.keep({ run: null });
    this.record = record;
  }

  /** Put a proposal that has arrived into the form, and say how things stand. */
  update(agent: Blueprint, there: Workspace): void {
    const { record, parts, busy } = this;
    const proposal = record?.state === "COMPLETED" ? (record.result as Proposal) : null;
    if (proposal !== null && !this.shown) {
      const [proposed, before, { open }] = [after(agent, proposal.calls), after(agent, proposal.calls, true), this.kept];
      for (const part of parts) if (open === null || open.includes(part.title)) part.propose(agent, proposed, before);
      this.shown = true;
    }
    const open = parts.filter((part) => part.proposed);
    const [ready, todo] = [open.filter((part) => !part.overtaken), this.shown ? parts.filter((part) => part.trouble) : []];
    const model = there.models.find((each) => each.name === there.defaults.model.name);
    const provider = model && !model.key_stored ? model.provider : null;
    const trouble = record?.held ? `On hold: ${record.held}.` : record?.model?.no_answer ? standing(record) : "";
    this.go.disabled = busy || provider !== null || open.length > 0;
    const titles = (some: Part[]): string[] => some.map((part) => `${part.title} ${part.trouble}`);
    const drawn = JSON.stringify([
      busy, this.running, record?.state, trouble, cost(record), provider, titles(open), titles(ready), titles(todo),
    ]);
    if (drawn === this.drawn) return;
    this.drawn = drawn;
    if (this.shown) this.keep({ open: open.map((part) => part.title) });

    const settle = (some: Part[], use: boolean): void => some.forEach((part) => part.settle(use));
    const list = (words: string, items: string[]): HTMLElement[] =>
      items.length === 0 ? [] : [h("p", { textContent: words }), h("ul", {}, ...items.map((item) => h("li", { textContent: item })))];
    const stop = button("Stop", () => this.does.attempt(this.says, () => this.does.stop(this.kept.run!)));
    this.says.replaceChildren(
      ...(provider ? [needsKey(provider)] : []),
      ...(busy ? [h("p", { textContent: trouble || "It is writing a proposal. That takes some seconds." })] : []),
      ...(this.running ? [h("div", { className: "buttons" }, stop)] : []),
      ...(record?.state === "FAILED" ? [
        h("p", { className: "trouble", textContent: `There is no proposal: ${(record.result as { reason: string }).reason}` }),
        h("p", { textContent: "You can try it again, or fill in the form yourself." }),
      ] : []),
      ...(record?.state === "CANCELLED" ? [h("p", { textContent: "It was stopped, and nothing has changed." })] : []),
      ...(open.length > 0 ? [h("p", {
        textContent: "The proposals stand in the form below, and nothing of them is stored until you use them. A model wrote "
          + "them, so check what they say, and the numbers above all.",
      })] : []),
      ...(ready.length > 0 ? [h(
        "div", { className: "buttons" },
        button("Use all proposals", () => settle(ready, true)), button("Use none of them", () => settle(open, false)),
      )] : []),
      ...list("Look at this in the form below:", todo.map((part) => `${part.title} ${part.trouble}`)),
      ...list("What the agent will not do:", proposal?.cannot ?? []),
      ...list("Visitors may ask this, and your description does not say it:", proposal?.missing ?? []),
      ...(record?.model ? [small(cost(record))] : []),
    );
    this.rest(); // a click was meant for what stood there before
  }
}

export const needsKey = (provider: string): HTMLElement =>
  h("p", { className: "who" }, "To store a key, run this in the terminal: ", h("code", { textContent: `uv run arrokothi key ${provider}` }));
