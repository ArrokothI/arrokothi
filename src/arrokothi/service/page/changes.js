import { NOBODY, effortOf, kindOf, questionsOf, same, whose } from "./form.js";
import { named } from "./talk.js";
const TOLD = "What it is told";
const ORDER = ["instructions", "opening", "fields", "tools", "model", "spending_cap_usd", "program"]; // as in the form
const question = ({ question, answer, exact }) => (answer ? `${question} → ${answer}${exact ? " (word for word)" : ""}` : question);
function detail({ name, type = "text", required, hint }) {
    const more = [type === "text" ? "" : kindOf(type), required ? "" : "not required", hint ?? ""].filter(Boolean).join(", ");
    return more ? `${name}: ${more}` : name;
}
const written = (value) => (typeof value === "string" ? value : JSON.stringify(value));
/** `names` are the arguments to speak of. Whoever reads this has to see it if the agent may write one of them itself. */
const settings = ({ fixed = {}, approver, at_most: most, label }, names) => [
    ...names.map((name) => `${name}: ${name in fixed ? written(fixed[name]) : "the agent writes it"}`),
    `Who says yes each time: ${whose(approver ?? NOBODY)}`,
    most ? `At most ${most === 1 ? "once" : `${most} times`} in one conversation` : "As often as the agent wants",
    ...(label ? [`Its title for the visitor: ${label}`] : []),
];
/** A tool that comes in, that goes, or that gets other settings. */
function tool(name, before, after) {
    const what = `Tool: ${named(name)}`;
    if (!after)
        return [what, ["The agent can use it"], []];
    const names = [...new Set([...Object.keys(before?.fixed ?? {}), ...Object.keys(after.fixed ?? {})])];
    if (!before)
        return [what, [], settings(after, names)];
    const version = (use) => (before.version === after.version ? [] : [`Version ${use.version}`]);
    return [what, [...version(before), ...settings(before, names)], [...version(after), ...settings(after, names)]];
}
const opening = (before, after) => [
    ["Greeting", [before?.greeting ?? ""], [after.greeting ?? ""]],
    ["Questions to click", questionsOf(before?.questions ?? []).map(question), questionsOf(after.questions ?? []).map(question)],
];
const sentences = (text) => [...new Intl.Segmenter([], { granularity: "sentence" }).segment(text)].map((each) => each.segment.trim());
/** Each place that a call changes. */
function places(call) {
    switch (call.function) {
        case "blueprint.rename":
            return [["Name", [call.arguments.replaces ?? ""], [call.arguments.name]]];
        case "blueprint.set_instructions":
            return [[TOLD, [call.arguments.replaces ?? ""], [call.arguments.text]]];
        case "blueprint.set_opening":
            return opening(call.arguments.replaces, call.arguments);
        case "blueprint.set_fields":
            return [["What it asks for", (call.arguments.replaces ?? []).map(detail), call.arguments.fields.map(detail)]];
        case "blueprint.add_tool":
            return [tool(call.arguments.tool, call.arguments.replaces, call.arguments)];
        case "blueprint.remove_tool":
            return [tool(call.arguments.tool)];
    }
}
/** Each place in one part of a draft. `before` is null if there is nothing to compare with. */
function placesIn(part, before, after) {
    switch (part) {
        case "instructions":
            return [before ? [TOLD, sentences(before), sentences(after)] : [TOLD, [], [after]]];
        case "opening":
            return opening(before, after);
        case "fields":
            return [["What it asks for", (before ?? []).map(detail), after.map(detail)]];
        case "tools": {
            const all = new Set([...(before ?? []), ...after].map(({ name }) => name));
            const find = (uses, name) => uses?.find((each) => each.name === name);
            return [...all].map((name) => tool(name, find(before, name), find(after, name)));
        }
        case "model": {
            const read = ({ name, effort, max_tokens: most }) => [name, `How long it may think: ${effortOf(effort)}`, `The longest answer: ${most} tokens`];
            return [["Model", before ? read(before) : [], read(after)]];
        }
        case "spending_cap_usd":
            return [["Spending cap", before ? [`$${before} for one conversation`] : [], [`$${after} for one conversation`]]];
        case "program":
            return [["What ArrokothI tells every agent", sentences(before), sentences(after)]];
        default: // nobody has written words for it yet, and a person has to see it all the same
            return [[part, before === null ? [] : [JSON.stringify(before)], [JSON.stringify(after)]]];
    }
}
/** The places that a call changes, by their names. */
export const names = (call) => places(call).map(([what]) => what).join(", ");
/** What is new in a place, and what is gone. If its lines only stand in another order, all of them. */
function compared([what, before, after]) {
    const [now, gone] = [after.filter((each) => !before.includes(each)), before.filter((each) => !after.includes(each))];
    const moved = now.length + gone.length === 0 && !same(before, after);
    return { what, now: (moved ? after : now).filter(Boolean), gone: (moved ? before : gone).filter(Boolean) };
}
const isSome = ({ now, gone }) => now.length + gone.length > 0;
/** `added` and `removed` are the sentences that are new in the instructions, and gone. A first version is new as a whole. */
export const changes = (calls, added, removed) => calls.flatMap(places).map((place) => (place[0] === TOLD && place[1][0] ? { what: TOLD, now: added, gone: removed } : compared(place))).filter(isSome);
/** What has changed since a version, part by part. If there was none, everything that is in the draft. */
export function since(changed) {
    const rank = ({ part }) => (ORDER.includes(part) ? ORDER.indexOf(part) : ORDER.length);
    return [...changed].sort((one, other) => rank(one) - rank(other)).flatMap(({ part, before, after }) => {
        const all = placesIn(part, before, after).map(compared);
        const read = all.filter(isSome);
        const unseen = "The words are the same. Something else is different, such as a line break.";
        return read.length > 0 || before === null ? read : [{ what: all[0].what, now: [unseen], gone: [] }];
    });
}
/** What stands in the part of the agent that this call changes. */
export function there({ name, draft }, call) {
    switch (call.function) {
        case "blueprint.rename": return name;
        case "blueprint.set_instructions": return draft.instructions;
        case "blueprint.set_opening": return draft.opening;
        case "blueprint.set_fields": return draft.fields;
        default: return draft.tools.find((each) => each.name === call.arguments.tool) ?? null;
    }
}
/**
 * The call that takes this one back. `left` is what stood in that part after it. If something else stands there by now,
 * the program refuses, so nobody's work gets lost.
 */
export function back(call, left) {
    const { blueprint } = call.arguments;
    switch (call.function) {
        case "blueprint.rename":
            return { function: call.function, arguments: { blueprint, name: call.arguments.replaces, replaces: left } };
        case "blueprint.set_instructions":
            return { function: call.function, arguments: { blueprint, text: call.arguments.replaces, replaces: left } };
        case "blueprint.set_opening":
            return { function: call.function, arguments: { blueprint, ...call.arguments.replaces, replaces: left } };
        case "blueprint.set_fields":
            return { function: call.function, arguments: { blueprint, fields: call.arguments.replaces, replaces: left } };
        default: {
            const { tool, replaces: use } = call.arguments;
            if (!use)
                return { function: "blueprint.remove_tool", arguments: { blueprint, tool, replaces: left } };
            const { version, fixed, approver, at_most, label } = use;
            const before = { version, fixed: fixed ?? {}, approver: approver ?? NOBODY, at_most: at_most ?? null, label: label ?? null };
            return { function: "blueprint.add_tool", arguments: { blueprint, tool, ...before, replaces: left } };
        }
    }
}
