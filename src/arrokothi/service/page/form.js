/**
 * The parts of an agent's form. Each one shows one part of the draft, and stores it with one function of the factory
 * when the person leaves it. What somebody is typing, and what is not stored yet, is never overwritten.
 */
import { insist } from "./ask.js";
import { button, h, small } from "./parts.js";
import { named } from "./talk.js";
const NOBODY = "nobody"; // the factory's word for: the agent may do it without a yes
const VISITOR = "visitor";
const same = (one, other) => JSON.stringify(one) === JSON.stringify(other);
export class Part {
    kind;
    node;
    title;
    waiting = false; // whether something here is not stored, and will not be by itself
    trouble = h("p", { className: "trouble", hidden: true });
    turn = 0;
    constructor(kind, changed) {
        this.kind = kind;
        this.title = kind.title;
        this.trouble.role = "alert";
        this.node = h("section", { className: "part" }, h("h2", { textContent: kind.title }));
        if (kind.help)
            this.node.append(small(kind.help));
        this.node.append(...kind.holds, this.trouble);
        this.node.onchange = () => changed(this);
    }
    /** Whether everything that stands here is stored. */
    isStored(agent) {
        return !this.waiting && same(this.kind.read(), this.kind.stored(agent));
    }
    /** Show what is stored, unless something here still has to be. */
    update(agent) {
        if (!this.waiting && !same(this.kind.read(), this.kind.stored(agent)))
            this.kind.fill(agent);
    }
    /** Store what stands here now. Returns null if there is nothing to store, or if something is still missing. */
    save(agent) {
        const [mine, value, missing] = [++this.turn, this.kind.read(), this.kind.missing?.() ?? ""];
        this.waiting = missing !== "" || !same(value, this.kind.stored(agent));
        this.say(missing && `Still to do: ${missing}`);
        if (missing || !this.waiting)
            return null;
        return async () => {
            try {
                const now = await this.kind.save(agent.blueprint, value);
                if (this.turn === mine)
                    this.waiting = false; // or else something newer is on its way
                return now;
            }
            catch (error) {
                if (this.turn === mine)
                    this.say(`Not stored: ${error instanceof Error ? error.message : error}.`);
                return null;
            }
        };
    }
    say(words) {
        this.trouble.hidden = words === "";
        this.trouble.textContent = words;
    }
}
/** Set an input, unless somebody is in it. */
function put(input, value) {
    if (document.activeElement !== input && input.value !== value)
        input.value = value;
}
export const label = (words, input) => h("label", {}, words, input);
const tick = (words, input) => h("label", { className: "tick" }, input, words);
export function choice(options, value = "") {
    const self = h("select", {}, ...options.map(([each, words]) => h("option", { value: each, textContent: words })));
    if (value)
        self.value = value;
    return self;
}
export const lines = (words) => words.split("\n").map((line) => line.trim()).filter(Boolean);
// ------------------------------------------------------------------------------- the parts
export function nameOf(changed) {
    const name = h("input", { type: "text", maxLength: 100, autocomplete: "off", ariaLabel: "Name" });
    return new Part({
        title: "Name", holds: [name],
        read: () => name.value.trim(),
        stored: (agent) => agent.name,
        fill: (agent) => put(name, agent.name),
        missing: () => (name.value.trim() ? "" : "give it a name."),
        save: (blueprint, value) => insist("blueprint.rename", { blueprint, name: value }),
    }, changed);
}
/** All parts of the draft, in the order in which a person thinks of them. */
export function partsOf(there, agent, changed) {
    const offered = new Map(there.tools.map((tool) => [tool.name, tool])); // of several versions, the last one
    const lost = agent.draft.tools.map((each) => each.name).filter((name) => !offered.has(name));
    const parts = [
        about(), opening(), details(() => changed(parts[2])), ...[...offered.values()].map((tool) => use(tool, there)),
        ...lost.map(gone), model(there), cap(),
    ].map((kind) => new Part(kind, changed));
    return parts;
}
function about() {
    const text = h("textarea", {
        rows: 10, ariaLabel: "What is it for?",
        placeholder: "For example: You answer the visitors of our bicycle shop. We repair all makes, Monday to Friday from 9 to 17. "
            + "A normal service costs 60 euros. Ask what is wrong with the bicycle, and how we can reach them.",
    });
    return {
        title: "What is it for?",
        help: "Write it as you would explain the job to a new colleague, with what they have to know, such as prices and opening hours. "
            + "What does not stand here, the agent cannot know.",
        holds: [text],
        read: () => text.value.trim(),
        stored: (agent) => agent.draft.instructions,
        fill: (agent) => put(text, agent.draft.instructions),
        save: (blueprint, value) => insist("blueprint.set_instructions", { blueprint, text: value }),
    };
}
function opening() {
    const greeting = h("textarea", { rows: 2, placeholder: "Hello! How can we help you?" });
    const questions = h("textarea", { rows: 4, placeholder: "How much is a repair?\nWhen are you open?" });
    return {
        title: "How does the chat begin?",
        help: "The visitor sees this before they write. You can leave both empty.",
        holds: [label("Greeting", greeting), label("Up to four questions that a visitor can click, one on each line", questions)],
        read: () => ({ greeting: greeting.value.trim(), questions: lines(questions.value) }),
        stored: ({ draft }) => ({ greeting: draft.opening.greeting, questions: draft.opening.questions }),
        fill: ({ draft }) => {
            put(greeting, draft.opening.greeting);
            put(questions, draft.opening.questions.join("\n"));
        },
        save: (blueprint, value) => insist("blueprint.set_opening", { blueprint, ...value }),
    };
}
function details(changed) {
    let rows = [];
    const place = h("div", {});
    const row = (detail) => {
        const name = h("input", { type: "text", value: detail?.name ?? "", placeholder: "Phone number", autocomplete: "off" });
        const type = choice([["text", "a text"], ["number", "a number"], ["yes_no", "yes or no"]], detail?.type ?? "text");
        const required = h("input", { type: "checkbox", checked: detail?.required ?? true });
        const hint = h("input", { type: "text", value: detail?.hint ?? "", placeholder: "With the area code", autocomplete: "off" });
        const self = {
            node: h("div", { className: "row" }), inputs: [name, type, required, hint],
            read: () => ({ name: name.value.trim(), type: type.value, required: required.checked, hint: hint.value.trim() }),
        };
        const remove = button("Remove", () => {
            rows = rows.filter((each) => each !== self);
            self.node.remove();
            changed();
        });
        self.node.append(label("What", name), label("It is", type), label("What exactly, if the name does not say it", hint), tick("The agent has to ask for it", required), remove);
        return self;
    };
    const add = button("Add a detail", () => {
        const made = row();
        rows.push(made);
        place.append(made.node);
        made.inputs[0].focus();
    });
    return {
        title: "What should it find out?",
        help: "The agent asks for these details, and notes the others when they come up. They are saved as the visitor names them, "
            + "and you find them in your inbox if nothing else has passed them on.",
        holds: [place, add],
        read: () => rows.map((each) => each.read()).filter((each) => each.name),
        stored: ({ draft }) => draft.fields.map(({ name, type, required, hint }) => ({ name, type, required, hint: hint ?? "" })),
        fill: ({ draft }) => {
            if (rows.some((each) => each.inputs.some((input) => input === document.activeElement)))
                return;
            rows = draft.fields.map((field) => row({ ...field, hint: field.hint ?? "" }));
            place.replaceChildren(...rows.map((each) => each.node));
        },
        save: (blueprint, value) => insist("blueprint.set_fields", { blueprint, fields: value }),
    };
}
/** Whatever says where something goes. A model must not guess it, so the form begins with asking the person. */
const WHERE = /^(to|cc|bcc|recipient|receiver|address|e?mail|phone|number|url|channel|account|calendar)s?$/i;
/** One argument of a tool: the agent writes it each time, or the person fixes it here. */
function argument(name, schema) {
    const known = schema.type === "boolean" ? [true, false] : schema.enum;
    const numeric = schema.type === "number" || schema.type === "integer";
    const canFix = known !== undefined || numeric || schema.type === "string" || schema.type === undefined;
    const who = choice([["agent", "The agent writes it"], ...(canFix ? [["me", "It is always"]] : [])], canFix && WHERE.test(name) ? "me" : "agent");
    const value = known
        ? choice(known.map((each) => [JSON.stringify(each), each === true ? "yes" : each === false ? "no" : String(each)]))
        : h("input", { type: numeric ? "number" : "text", autocomplete: "off" });
    const place = h("div", { className: "argument" }, label(name, who), value);
    value.ariaLabel = `What ${name} always is`;
    if (schema.description)
        place.append(small(schema.description));
    const drawn = () => { value.hidden = who.value === "agent"; };
    who.addEventListener("change", drawn);
    drawn();
    return {
        name, node: place,
        read: () => (who.value === "agent" ? undefined : known ? JSON.parse(value.value) : numeric ? Number(value.value) : value.value.trim()),
        missing: () => who.value === "me" && value.value.trim() === "",
        fill: (fixed) => {
            put(who, fixed === undefined ? "agent" : "me");
            if (fixed !== undefined)
                put(value, known ? JSON.stringify(fixed) : String(fixed));
            drawn();
        },
    };
}
const KINDS = {
    "acts outside": "It does something outside of this program.",
    "reads outside": "It only looks something up outside of this program.",
    "stays inside": "It sends nothing out of this program.",
};
/** One tool that is offered here: whether the agent has it, what is fixed, whose yes it needs, and how often. */
function use(tool, there) {
    const schema = tool.input;
    const outside = tool.touches === "acts outside";
    const called = schema.title ?? named(tool.name);
    const has = h("input", { type: "checkbox" });
    const takes = Object.entries(schema.properties ?? {}).map(([name, each]) => argument(name, each));
    const approver = choice([
        ...there.approvers.map((each) => [
            each, each === VISITOR ? "The visitor, in the chat" : `The ${each.replaceAll("-", " ")}, in the inbox`,
        ]),
        [NOBODY, "Nobody's: the agent just does it"],
    ], tool.touches === "stays inside" ? NOBODY : there.defaults.approver);
    const most = h("input", { type: "number", min: "1", step: "1", placeholder: "no limit" });
    if (outside)
        most.value = String(there.defaults.at_most);
    const heading = h("input", { type: "text", maxLength: 100, value: there.defaults.label, autocomplete: "off" });
    const settings = h("div", { className: "settings" }, h("h3", { textContent: "What goes into it" }), ...takes.map((each) => each.node), ...(outside && takes.length > 0 ? [small("Say yourself where it goes, such as an address. A model can get it wrong.")] : []), h("h3", { textContent: "How it is used" }), label("Whose yes does it need each time?", approver), label("How often in one conversation, at most?", most), label("Under which heading does the visitor see it? Without one, they do not see it.", heading));
    let version = tool.version;
    const drawn = () => { settings.hidden = !has.checked; };
    has.addEventListener("change", drawn);
    drawn();
    return {
        title: `May it use this: ${called}?`,
        help: [schema.description, KINDS[tool.touches]].filter(Boolean).join(" "),
        holds: [tick("Yes", has), settings],
        read: () => has.checked
            ? {
                version, approver: approver.value, at_most: most.value === "" ? null : Number(most.value), label: heading.value.trim(),
                fixed: takes.map((each) => [each.name, each.read()]).filter(([, value]) => value !== undefined),
            }
            : null,
        stored: ({ draft }) => {
            const found = draft.tools.find((each) => each.name === tool.name);
            if (found === undefined)
                return null;
            const fixed = takes.map(({ name }) => [name, found.fixed?.[name]]).filter(([, value]) => value !== undefined);
            return { version: found.version, approver: found.approver ?? NOBODY, at_most: found.at_most ?? null, label: found.label ?? "", fixed };
        },
        fill: ({ draft }) => {
            const found = draft.tools.find((each) => each.name === tool.name);
            has.checked = found !== undefined;
            if (found !== undefined) {
                version = found.version;
                takes.forEach((each) => each.fill(found.fixed?.[each.name]));
                put(approver, found.approver ?? NOBODY);
                put(most, String(found.at_most ?? ""));
                put(heading, found.label ?? "");
            }
            drawn();
        },
        missing: () => {
            if (!has.checked)
                return "";
            const open = takes.filter((each) => each.missing()).map((each) => each.name);
            if (open.length > 0)
                return `type what "${open[0]}" always is, or let the agent write it.`;
            return approver.value === VISITOR && !heading.value.trim() ? "write the heading under which the visitor is asked." : "";
        },
        save: (blueprint, value) => value === null
            ? insist("blueprint.remove_tool", { blueprint, tool: tool.name })
            : insist("blueprint.add_tool", {
                blueprint, tool: tool.name, version: value.version, fixed: Object.fromEntries(value.fixed),
                approver: value.approver, at_most: value.at_most, label: value.label || null,
            }),
    };
}
/** A tool that the draft has, and that is no longer offered here. It can only be taken out. */
function gone(tool) {
    const has = h("input", { type: "checkbox" });
    const stored = ({ draft }) => draft.tools.some((each) => each.name === tool);
    return {
        title: `It still has this: ${named(tool)}`,
        help: "This is no longer offered here, so the agent cannot run with it.",
        holds: [tick("Keep it", has)],
        read: () => has.checked,
        stored,
        fill: (agent) => { has.checked = stored(agent); },
        missing: () => (has.checked ? "take it out." : ""),
        save: (blueprint) => insist("blueprint.remove_tool", { blueprint, tool }),
    };
}
// ----------------------------------------------------------------------- the model, and money
function model(there) {
    const name = choice(there.models.map((each) => [each.name, each.name]));
    name.ariaLabel = "Which model answers?";
    const effort = choice([["low", "briefly"], ["medium", "longer"], ["high", "longest"]]);
    const tokens = h("input", { type: "number", min: "1", max: "32000", step: "1" });
    let before = "";
    return {
        title: "Which model answers?",
        holds: [
            name,
            h("details", {}, h("summary", { textContent: "More settings" }), label("How long it may think before an answer", effort), label("The longest answer, in tokens, with what it thinks", tokens)),
        ],
        read: () => ({ name: name.value, max_tokens: Number(tokens.value), effort: effort.value }),
        stored: ({ draft }) => ({ name: draft.model.name, max_tokens: draft.model.max_tokens, effort: draft.model.effort }),
        fill: ({ draft }) => {
            before = draft.model.name;
            put(name, draft.model.name);
            put(effort, draft.model.effort);
            put(tokens, String(draft.model.max_tokens));
        },
        save: async (blueprint, value) => {
            // Another model gets the settings that were tried with it, and not those of the one before.
            const settings = value.name === before ? { max_tokens: value.max_tokens, effort: value.effort } : {};
            const now = await insist("blueprint.set_model", { blueprint, model: value.name, ...settings });
            before = now.draft.model.name;
            return now;
        },
    };
}
function cap() {
    const dollars = h("input", { type: "text", inputMode: "decimal", autocomplete: "off", ariaLabel: "Dollars for one conversation" });
    return {
        title: "What may one conversation cost?",
        help: "The most that its model calls may cost, in dollars. Then the conversation ends.",
        holds: [h("div", { className: "money" }, "$", dollars)],
        read: () => dollars.value.trim(),
        stored: (agent) => agent.draft.spending_cap_usd,
        fill: (agent) => put(dollars, agent.draft.spending_cap_usd),
        save: (blueprint, value) => insist("blueprint.set_spending_cap", { blueprint, usd: value }),
    };
}
