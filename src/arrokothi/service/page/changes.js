import { NOBODY, kindOf, questionsOf, whose } from "./form.js";
import { named } from "./talk.js";
const TOLD = "What it is told";
const tool = (name) => `Tool: ${named(name)}`;
const question = ({ question, answer, exact }) => (answer ? `${question} → ${answer}${exact ? " (word for word)" : ""}` : question);
function detail({ name, type = "text", required, hint }) {
    const more = [type === "text" ? "" : kindOf(type), required ? "" : "not required", hint ?? ""].filter(Boolean).join(", ");
    return more ? `${name}: ${more}` : name;
}
const settings = ({ fixed, approver, at_most: most, label }) => [
    ...Object.entries(fixed ?? {}).map(([name, value]) => `${name}: ${typeof value === "string" ? value : JSON.stringify(value)}`),
    `Who says yes each time: ${whose(approver ?? NOBODY)}`,
    ...(most ? [`At most ${most === 1 ? "once" : `${most} times`} in one conversation`] : []),
    ...(label ? [`Its title for the visitor: ${label}`] : []),
];
/** Each part that a call changes, with what stood there before and what stands there after it. */
function parts(call) {
    switch (call.function) {
        case "blueprint.rename":
            return [["Name", [call.arguments.replaces ?? ""], [call.arguments.name]]];
        case "blueprint.set_instructions":
            return [[TOLD, [call.arguments.replaces ?? ""], [call.arguments.text]]];
        case "blueprint.set_opening": {
            const { greeting = "", questions = [], replaces } = call.arguments;
            return [
                ["Greeting", [replaces?.greeting ?? ""], [greeting]],
                ["Questions to click", questionsOf(replaces?.questions ?? []).map(question), questionsOf(questions).map(question)],
            ];
        }
        case "blueprint.set_fields":
            return [["What it asks for", (call.arguments.replaces ?? []).map(detail), call.arguments.fields.map(detail)]];
        case "blueprint.add_tool":
            return [[tool(call.arguments.tool), call.arguments.replaces ? settings(call.arguments.replaces) : [], settings(call.arguments)]];
        case "blueprint.remove_tool":
            return [[tool(call.arguments.tool), ["The agent can use it"], []]];
    }
}
/** The parts that a call changes, by their names. */
export const names = (call) => parts(call).map(([what]) => what).join(", ");
/** `added` and `removed` are the sentences that are new in the instructions, and gone. A first version is new as a whole. */
export function changes(calls, added, removed) {
    return calls.flatMap(parts).map(([what, before, after]) => {
        const [now, gone] = what === TOLD && before[0]
            ? [added, removed] : [after.filter((each) => !before.includes(each)), before.filter((each) => !after.includes(each))];
        return { what, now: now.filter(Boolean), gone: gone.filter(Boolean) };
    }).filter(({ now, gone }) => now.length + gone.length > 0);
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
