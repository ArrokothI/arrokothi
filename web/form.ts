/**
 * The parts of an agent's form. Each one shows one part of the draft, and stores it with one function of the factory
 * when the person leaves it. What somebody is typing, and what is not stored yet, is never overwritten. And the page
 * always says what a change replaces, so nothing is overwritten in the program that the person has not seen.
 */
import { type Answer, insist } from "./ask.js";
import { button, h, resting, small } from "./parts.js";
import { named } from "./talk.js";

export type Blueprint = Answer<"blueprint.open">;
type Draft = Blueprint["draft"];
export type Workspace = Answer<"workspace.inspect">;
type Tool = Workspace["tools"][number];
type Detail = { name: string; type: "text" | "number" | "yes_no"; required: boolean; hint: string };
export type Question = { question: string; answer: string; exact: boolean }; // without an answer, the agent gives its own
type Input = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

export const NOBODY = "nobody"; // the factory's word for: the agent may do it without a yes
const VISITOR = "visitor";
const MOST_QUESTIONS = 4;
const KINDS_OF_DETAIL: [Detail["type"], string][] = [["text", "a text"], ["number", "a number"], ["yes_no", "yes or no"]];
const EFFORTS: [Draft["model"]["effort"], string][] = [["low", "briefly"], ["medium", "longer"], ["high", "longest"]];

export const effortOf = (effort: Draft["model"]["effort"]): string => new Map(EFFORTS).get(effort)!;
export const kindOf = (type: Detail["type"]): string => new Map(KINDS_OF_DETAIL).get(type)!;
export const whose = (approver: string): string =>
  approver === NOBODY ? "nobody" : approver === VISITOR ? "the visitor, in the chat" : `the ${approver.replaceAll("-", " ")}, in the inbox`;

// ------------------------------------------------------------------------------ one part

type Kind = {
  title: string;
  help?: string;
  holds: (Node | string)[]; // what stands in it
  read: () => unknown; // what it says now, in the same form as `stored`
  stored: (agent: Blueprint) => unknown;
  fill: (agent: Blueprint) => void; // show what is stored
  missing?: () => string; // what a person still has to do before it can be stored
  save: (value: any, seen: Blueprint) => Promise<Blueprint>; // `value` is what `read` returned. It replaces what `seen` has
};

/** Whether nobody has said yet what the agent is for, or anything else about what it does. */
export const isBlank = ({ draft: { instructions, opening, fields, tools } }: Blueprint): boolean =>
  same([instructions, opening.greeting, opening.questions, fields, tools], ["", "", [], [], []]);
export const same = (one: unknown, other: unknown): boolean => JSON.stringify(one) === JSON.stringify(other);

export class Part {
  readonly node: HTMLElement;
  readonly title: string;
  waiting = false; // whether something here is not stored, and will not be by itself
  private readonly kind: Kind;
  private readonly said = h("p", { className: "trouble", hidden: true });
  private readonly choice = h("div", { className: "choice", hidden: true }); // where the person decides between two contents
  private readonly rest = resting(this.choice);
  private beside: Blueprint | null = null; // whose content stands in there
  private turn = 0;
  private sending = 0; // how many contents of this part are on their way

  /** `seen` is the agent whose content the person saw here last. */
  constructor(private readonly make: (changed: () => void) => Kind, private seen: Blueprint, private readonly changed: (part: Part) => void) {
    this.kind = make(() => changed(this));
    this.title = this.kind.title;
    this.said.role = "alert";
    this.node = h("section", { className: "part" }, h("h2", { textContent: this.title }));
    if (this.kind.help) this.node.append(small(this.kind.help));
    this.node.append(...this.kind.holds, this.said, this.choice);
    this.node.onchange = () => changed(this);
  }

  /** Whether everything that stands here is stored. */
  isStored(agent: Blueprint): boolean {
    return !this.waiting && same(this.kind.read(), this.kind.stored(agent));
  }

  /** Whether the person has seen what is stored here. Somebody can change it while they are in a field, which keeps still. */
  hasSeen(agent: Blueprint): boolean {
    return same(this.kind.stored(this.seen), this.kind.stored(agent));
  }

  /** Show what is stored. If something here still has to be, it stays, and what somebody else has stored comes beside it. */
  update(agent: Blueprint): void {
    const now = this.kind.stored(agent);
    if (this.waiting) {
      if (this.sending === 0 && !same(now, this.kind.stored(this.beside ?? this.seen))) this.compare(agent);
      return;
    }
    if (!same(this.kind.read(), now)) this.kind.fill(agent);
    if (same(this.kind.read(), now) || !this.node.contains(document.activeElement)) this.seen = agent;
  }

  /** Store what stands here now. Returns null if there is nothing to store, or if a person has to do something first. */
  save(agent: Blueprint): (() => Promise<Blueprint | null>) | null {
    if (this.beside !== null) return null; // first they decide
    const [mine, value, missing] = [++this.turn, this.kind.read(), this.kind.missing?.() ?? ""];
    // With another content on its way, what `agent` has is not what will stand there.
    this.waiting = missing !== "" || this.sending > 0 || !same(value, this.kind.stored(agent));
    this.say(missing && `Still to do: ${missing}`);
    if (missing || !this.waiting) return null;
    this.sending++;
    return async () => {
      try {
        this.seen = await this.kind.save(value, this.seen);
        if (this.turn === mine) this.waiting = false; // or else something newer is on its way
        return this.seen;
      } catch (error) {
        if (this.turn === mine) this.say(`Not stored: ${error instanceof Error ? error.message : error}.`);
        return null;
      } finally {
        this.sending--;
      }
    };
  }

  /** Show what is stored now beside what stands in the form. The person can take over words from it, and then decides. */
  private compare(agent: Blueprint): void {
    this.beside = agent;
    this.choice.hidden = false;
    this.choice.replaceChildren(
      h("p", { textContent: "Somebody has changed this since you looked at it. Now it says:" }), this.twin(agent),
      h(
        "div", { className: "buttons" },
        button("Store mine", () => this.decide(agent, true)), button("Take this", () => this.decide(agent, false)),
      ),
    );
    this.rest(); // a click was meant for what stood there before
  }

  /** The same controls once more, only to look at. */
  private twin(agent: Blueprint): HTMLElement {
    const twin = this.make(() => undefined);
    twin.fill(agent);
    const stored = h("div", { className: "stored" }, ...twin.holds);
    for (const each of stored.querySelectorAll<HTMLInputElement>("input, textarea, select, button")) {
      each.readOnly = true; // its words can still be copied
      each.disabled = each.tagName !== "TEXTAREA" && each.type !== "text";
    }
    return stored;
  }

  private decide(agent: Blueprint, mine: boolean): void {
    if (!mine) {
      (document.activeElement as HTMLElement | null)?.blur(); // `fill` leaves a field alone while somebody is in it
      this.kind.fill(agent);
    }
    [this.seen, this.beside] = [agent, null];
    this.choice.hidden = true;
    this.choice.replaceChildren();
    this.changed(this);
  }

  private say(words: string): void {
    this.said.hidden = words === "";
    this.said.textContent = words;
  }
}

/** Set an input, unless somebody is in it. */
function put(input: Input, value: string): void {
  if (document.activeElement !== input && input.value !== value) input.value = value;
}

export const label = (words: string, input: HTMLElement): HTMLLabelElement => h("label", {}, words, input);
const tick = (words: string, input: HTMLInputElement): HTMLLabelElement => h("label", { className: "tick" }, input, words);

export function choice(options: [value: string, words: string][], value = ""): HTMLSelectElement {
  const self = h("select", {}, ...options.map(([each, words]) => h("option", { value: each, textContent: words })));
  if (value) self.value = value;
  return self;
}

export const lines = (words: string): string[] => words.split("\n").map((line) => line.trim()).filter(Boolean);

type Row<Item> = { inputs: Input[]; holds: Node[]; read: () => Item };

/** Rows that a person adds and removes, at most so many. `make` makes the inputs of one, for a new one without its item. */
function rows<Item>(words: string, most: number, changed: () => void, make: (item?: Item) => Row<Item>) {
  type Placed = Row<Item> & { node: HTMLElement };
  let all: Placed[] = [];
  const place = h("div", {});
  const keep = (some: Placed[]): void => {
    all = some;
    add.hidden = all.length >= most;
  };
  const row = (item?: Item): Placed => {
    const made = make(item);
    const remove = button("Remove", () => {
      keep(all.filter((each) => each !== self));
      self.node.remove();
      changed();
    });
    const self = { ...made, node: h("div", { className: "row" }, ...made.holds, remove) };
    return self;
  };
  const add = button(words, () => {
    const made = row();
    keep([...all, made]);
    place.append(made.node);
    made.inputs[0]!.focus();
  });
  return {
    holds: [place, add],
    read: (): Item[] => all.map((each) => each.read()),
    fill: (items: Item[]): void => {
      if (all.some((each) => each.inputs.some((input) => input === document.activeElement))) return;
      keep(items.map((item) => row(item)));
      place.replaceChildren(...all.map((each) => each.node));
    },
  };
}

// ------------------------------------------------------------------------------- the parts

export function name(): Kind {
  const name = h("input", { type: "text", maxLength: 100, autocomplete: "off", ariaLabel: "Name" });
  return {
    title: "Name", holds: [name],
    read: () => name.value.trim(),
    stored: (agent) => agent.name,
    fill: (agent) => put(name, agent.name),
    missing: () => (name.value.trim() ? "" : "give it a name."),
    save: (value: string, seen) => insist("blueprint.rename", { blueprint: seen.blueprint, name: value, replaces: seen.name }),
  };
}

/** All parts of the draft, in the order in which a person thinks of them. */
export function partsOf(there: Workspace, agent: Blueprint, changed: (part: Part) => void): Part[] {
  const offered = new Map(there.tools.map((tool) => [tool.name, tool])); // of several versions, the last one
  const lost = agent.draft.tools.map((each) => each.name).filter((name) => !offered.has(name));
  return [
    about, opening, details, ...[...offered.values()].map((tool) => () => use(tool, there)),
    ...lost.map((name) => () => gone(name)), () => model(there), cap,
  ].map((make) => new Part(make, agent, changed));
}

function about(): Kind {
  const title = "What is it for?";
  const text = h("textarea", {
    rows: 10, ariaLabel: title,
    placeholder: "For example: You answer the visitors of our bicycle shop. We repair all makes, Monday to Friday from 9 to 17. "
      + "A normal service costs 60 euros. Ask what is wrong with the bicycle, and how we can reach them.",
  });
  return {
    title,
    help: "The agent reads this before each answer. Write it as you would explain the job to a new colleague: what they have "
      + "to know, such as prices and opening hours, and how they should talk with visitors. What does not stand in this form, "
      + "the agent cannot know.",
    holds: [text],
    read: () => text.value.trim(),
    stored: (agent) => agent.draft.instructions,
    fill: (agent) => put(text, agent.draft.instructions),
    save: (value: string, { blueprint, draft }) =>
      insist("blueprint.set_instructions", { blueprint, text: value, replaces: draft.instructions }),
  };
}

/** The questions that a visitor can click, all in one form and in the order that `read` gives them. The program leaves
 * out what nobody has said. */
export const questionsOf = (some: (string | { question: string; answer?: string; exact?: boolean })[]): Question[] =>
  some.map((each) => (typeof each === "string" ? { question: each } : each)).map((each: Partial<Question>) => (
    { question: each.question!, answer: each.answer ?? "", exact: each.exact ?? false }
  ));

function opening(changed: () => void): Kind {
  type Asked = Question & { mine: boolean };
  type Opening = { greeting: string; questions: Question[] };
  const greeting = h("textarea", { rows: 2, placeholder: "Hello! How can we help you?" });
  const questions = rows<Asked>("Add a question", MOST_QUESTIONS, changed, (item) => {
    const question = h("input", { type: "text", maxLength: 100, value: item?.question ?? "", placeholder: "When are you open?", autocomplete: "off" });
    const who = choice(
      [["agent", "The agent"], ["fit", "You, and the agent makes it fit"], ["exact", "You, word for word"]],
      item?.answer ? (item.exact ? "exact" : "fit") : "agent",
    );
    const answer = h("textarea", { rows: 3, maxLength: 2000, value: item?.answer ?? "" });
    const place = label("Your answer", answer);
    const drawn = (): void => { place.hidden = who.value === "agent"; };
    who.addEventListener("change", drawn);
    drawn();
    return {
      inputs: [question, who, answer], holds: [label("The question", question), label("Who writes the answer?", who), place],
      read: () => {
        const mine = who.value !== "agent";
        return { question: question.value.trim(), answer: mine ? answer.value.trim() : "", exact: who.value === "exact", mine };
      },
    };
  });
  return {
    title: "How does the chat begin?",
    help: "The visitor sees the greeting and the questions before they write. You can leave out both.",
    holds: [
      label("Greeting", greeting), h("h3", { textContent: "Questions that a visitor can click" }), ...questions.holds,
      small(`At most ${MOST_QUESTIONS}. If you write the answer, the agent also gives it when a visitor asks in other words. Word for word, `
        + "a click brings it at once and costs nothing."),
    ],
    read: (): Opening => ({
      greeting: greeting.value.trim(),
      questions: questions.read().filter((each) => each.question).map(({ mine, ...each }) => each),
    }),
    stored: ({ draft: { opening } }): Opening => ({ greeting: opening.greeting, questions: questionsOf(opening.questions) }),
    fill: (agent) => {
      put(greeting, agent.draft.opening.greeting);
      questions.fill(questionsOf(agent.draft.opening.questions).map((each) => ({ ...each, mine: each.answer !== "" })));
    },
    missing: () => {
      const open = questions.read().find((each) => (each.question ? each.mine && !each.answer : each.answer));
      if (open === undefined) return "";
      return open.question ? `write your answer to "${open.question}", or let the agent write it.` : "write the question, or remove the row.";
    },
    save: ({ greeting, questions }: Opening, { blueprint, draft }) => insist("blueprint.set_opening", {
      blueprint, greeting, questions: questions.map((each) => (each.answer ? each : each.question)), replaces: draft.opening,
    }),
  };
}

function details(changed: () => void): Kind {
  const all = rows<Detail>("Add a detail", Infinity, changed, (detail) => {
    const name = h("input", { type: "text", value: detail?.name ?? "", placeholder: "Phone number", autocomplete: "off" });
    const type = choice(KINDS_OF_DETAIL, detail?.type ?? "text");
    const required = h("input", { type: "checkbox", checked: detail?.required ?? true });
    const hint = h("input", { type: "text", value: detail?.hint ?? "", placeholder: detail ? "" : "With the area code", autocomplete: "off" });
    return {
      inputs: [name, type, required, hint],
      holds: [
        label("What", name), label("It is", type), label("A hint for the agent, if the name alone is not clear", hint),
        tick("The agent has to ask for it", required),
      ],
      read: () => ({ name: name.value.trim(), type: type.value as Detail["type"], required: required.checked, hint: hint.value.trim() }),
    };
  });
  return {
    title: "What should it find out?",
    help: "The agent asks for these details, and notes the others when they come up. They are saved as the visitor names them, "
      + "and you find them in your inbox if nothing else has passed them on.",
    holds: all.holds,
    read: () => all.read().filter((each) => each.name),
    stored: ({ draft }) => draft.fields.map(({ name, type, required, hint }) => ({ name, type, required, hint: hint ?? "" })),
    fill: ({ draft }) => all.fill(draft.fields.map((field) => ({ ...field, hint: field.hint ?? "" }))),
    missing: () => (all.read().some((each) => !each.name && each.hint) ? "say what it should find out, or remove the row." : ""),
    save: (value: Detail[], { blueprint, draft }) =>
      insist("blueprint.set_fields", { blueprint, fields: value, replaces: draft.fields }),
  };
}

// ------------------------------------------------------------------------------- a tool

type Argument = {
  name: string;
  node: HTMLElement;
  read: () => unknown; // undefined: the agent writes it
  missing: () => boolean; // it should always be the same, and nobody has said what
  fill: (value: unknown) => void;
  begin: () => void; // as for a new tool, whatever stands here
};

/**
 * One argument of a tool: the agent writes it each time, or the person fixes it here. `where` is whether it says where
 * something goes. An agent must not guess that, so the form begins with asking the person.
 */
function argument(name: string, schema: { type?: string; enum?: unknown[]; description?: string }, where: boolean): Argument {
  const known = schema.type === "boolean" ? [true, false] : schema.enum;
  const numeric = schema.type === "number" || schema.type === "integer";
  const canFix = known !== undefined || numeric || schema.type === "string" || schema.type === undefined;
  const first = canFix && where ? "me" : "agent";
  const who = choice([["agent", "The agent writes it"], ...(canFix ? [["me", "It is always"] as [string, string]] : [])], first);
  const value = known
    ? choice(known.map((each) => [JSON.stringify(each), each === true ? "yes" : each === false ? "no" : String(each)]))
    : h("input", { type: numeric ? "number" : "text", autocomplete: "off" });
  const place = h("div", { className: "argument" }, label(name, who), value);
  value.ariaLabel = `What ${name} always is`;
  if (schema.description) place.append(small(schema.description));
  const drawn = (): void => { value.hidden = who.value === "agent"; };
  who.addEventListener("change", drawn);
  drawn();
  const blank = value.value;
  const set = (whose: string, what: string): void => {
    put(who, whose);
    put(value, what);
    drawn();
  };
  return {
    name, node: place,
    read: () => (who.value === "agent" ? undefined : known ? JSON.parse(value.value) : numeric ? Number(value.value) : value.value.trim()),
    missing: () => who.value === "me" && value.value.trim() === "",
    fill: (fixed) => (fixed === undefined ? set("agent", blank) : set("me", known ? JSON.stringify(fixed) : String(fixed))),
    begin: () => set(first, blank),
  };
}

const KINDS = {
  "acts outside": "It does something outside of this program.",
  "reads outside": "It only looks something up outside of this program.",
  "stays inside": "It sends nothing out of this program.",
};

/** One tool that is offered here: whether the agent has it, what is fixed, whose yes it needs, and how often. */
function use(tool: Tool, there: Workspace): Kind {
  type Schema = { title?: string; description?: string; properties?: Record<string, { type?: string }> };
  type Use = { version: string; fixed: [string, unknown][]; approver: string; at_most: number | null; label: string };
  const schema = tool.input as Schema;
  const outside = tool.touches === "acts outside";
  const called = schema.title ?? named(tool.name);
  const has = h("input", { type: "checkbox" });
  const takes = Object.entries(schema.properties ?? {}).map(([name, each]) => argument(name, each, tool.where.includes(name)));
  const first = { approver: tool.touches === "stays inside" ? NOBODY : there.defaults.approver, most: outside ? String(there.defaults.at_most) : "" };
  const approver = choice([
    ...there.approvers.map((each): [string, string] => [each, whose(each).replace("the", "The")]),
    [NOBODY, "Nobody's: the agent just does it"],
  ], first.approver);
  // No number field: of "2-", a browser would tell the page only that nothing stands there, and that means no limit.
  const most = h("input", { type: "text", inputMode: "numeric", placeholder: "no limit", value: first.most, autocomplete: "off" });
  const heading = h("input", { type: "text", maxLength: 100, value: there.defaults.label, autocomplete: "off" });
  const settings = h(
    "div", { className: "settings" },
    h("h3", { textContent: "What goes into it" }), ...takes.map((each) => each.node),
    ...(outside && takes.length > 0 ? [small("Say yourself where it goes, such as an address. A model can get it wrong.")] : []),
    h("h3", { textContent: "How it is used" }), label("Whose yes does it need each time?", approver),
    label("How often in one conversation, at most?", most), label("The title over it in the visitor's chat", heading),
    small("Under this title, the visitor reads whether it was done, or says yes to it. Without one, they see nothing of it."),
  );
  let version = tool.version;
  const found = (draft: Draft) => draft.tools.find((each) => each.name === tool.name);
  const drawn = (): void => { settings.hidden = !has.checked; };
  has.addEventListener("change", drawn);
  drawn();
  return {
    title: `May it use this: ${called}?`,
    help: [schema.description, KINDS[tool.touches]].filter(Boolean).join(" "),
    holds: [tick("Yes", has), settings],
    read: (): Use | null => has.checked
      ? {
          version, approver: approver.value, at_most: most.value.trim() ? Number(most.value) : null, label: heading.value.trim(),
          fixed: takes.map((each) => [each.name, each.read()] as [string, unknown]).filter(([, value]) => value !== undefined),
        }
      : null,
    stored: ({ draft }): Use | null => {
      const now = found(draft);
      if (now === undefined) return null;
      const fixed = takes.map(({ name }) => [name, now.fixed?.[name]] as [string, unknown]).filter(([, value]) => value !== undefined);
      return { version: now.version, approver: now.approver ?? NOBODY, at_most: now.at_most ?? null, label: now.label ?? "", fixed };
    },
    fill: ({ draft }) => {
      const now = found(draft);
      has.checked = now !== undefined;
      version = now?.version ?? tool.version;
      // If the draft does not have the tool any more, everything begins as for a new one.
      takes.forEach((each) => (now ? each.fill(now.fixed?.[each.name]) : each.begin()));
      put(approver, now ? now.approver ?? NOBODY : first.approver);
      put(most, now ? String(now.at_most ?? "") : first.most);
      put(heading, now ? now.label ?? "" : there.defaults.label);
      drawn();
    },
    missing: () => {
      if (!has.checked) return "";
      const open = takes.filter((each) => each.missing()).map((each) => each.name);
      if (open.length > 0) return `type what "${open[0]}" always is, or let the agent write it.`;
      if (!/^([1-9]\d*)?$/.test(most.value.trim())) return "say how often, from 1, or leave it empty for no limit.";
      return approver.value === VISITOR && !heading.value.trim() ? "write the title under which the visitor is asked." : "";
    },
    save: (value: Use | null, { blueprint, draft }) => {
      const which = { blueprint, tool: tool.name, replaces: found(draft) ?? null };
      return value === null
        ? insist("blueprint.remove_tool", which)
        : insist("blueprint.add_tool", {
            ...which, version: value.version, fixed: Object.fromEntries(value.fixed),
            approver: value.approver, at_most: value.at_most, label: value.label || null,
          });
    },
  };
}

/** A tool that the draft has, and that is no longer offered here. It can only be taken out. */
function gone(tool: string): Kind {
  const has = h("input", { type: "checkbox" });
  const stored = ({ draft }: Blueprint): boolean => draft.tools.some((each) => each.name === tool);
  return {
    title: `It still has this: ${named(tool)}`,
    help: "This is no longer offered here, so the agent cannot run with it.",
    holds: [tick("Keep it", has)],
    read: () => has.checked,
    stored,
    fill: (agent) => { has.checked = stored(agent); },
    missing: () => (has.checked ? "take it out." : ""),
    save: (_, { blueprint, draft }) =>
      insist("blueprint.remove_tool", { blueprint, tool, replaces: draft.tools.find((each) => each.name === tool) ?? null }),
  };
}

// ----------------------------------------------------------------------- the model, and money

function model(there: Workspace): Kind {
  type Model = { name: string; max_tokens: number; effort: "low" | "medium" | "high" };
  const name = choice(there.models.map((each) => [each.name, each.name]));
  name.ariaLabel = "Which model answers?";
  const effort = choice(EFFORTS);
  const tokens = h("input", { type: "number", min: "1", max: "32000", step: "1" });
  return {
    title: "Which model answers?",
    holds: [
      name,
      h("details", {}, h("summary", { textContent: "More settings" }), label("How long it may think before an answer", effort),
        label("The longest answer, in tokens, with what it thinks", tokens)),
    ],
    read: (): Model => ({ name: name.value, max_tokens: Number(tokens.value), effort: effort.value as Model["effort"] }),
    stored: ({ draft }) => ({ name: draft.model.name, max_tokens: draft.model.max_tokens, effort: draft.model.effort }),
    fill: ({ draft }) => {
      put(name, draft.model.name);
      put(effort, draft.model.effort);
      put(tokens, String(draft.model.max_tokens));
    },
    save: (value: Model, { blueprint, draft: { model: before } }) => {
      // Another model gets the settings that were tried with it, and not those of the one before.
      const settings = value.name === before.name ? { max_tokens: value.max_tokens, effort: value.effort } : {};
      return insist("blueprint.set_model", { blueprint, model: value.name, ...settings, replaces: before });
    },
  };
}

function cap(): Kind {
  const dollars = h("input", { type: "text", inputMode: "decimal", autocomplete: "off", ariaLabel: "Dollars for one conversation" });
  return {
    title: "What may one conversation cost?",
    help: "The most that its model calls may cost, in dollars. Then the conversation ends.",
    holds: [h("div", { className: "money" }, "$", dollars)],
    read: () => dollars.value.trim(),
    stored: (agent) => agent.draft.spending_cap_usd,
    fill: (agent) => put(dollars, agent.draft.spending_cap_usd),
    save: (value: string, { blueprint, draft }) =>
      insist("blueprint.set_spending_cap", { blueprint, usd: value, replaces: draft.spending_cap_usd }),
  };
}
