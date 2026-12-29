/**
 * What a round of the wizard changes in an agent: its calls as a person reads them, and how to take each one back.
 * Plain functions.
 */
import { type Body } from "./ask.js";
import { type Blueprint, type Question, NOBODY, kindOf, questionsOf, whose } from "./form.js";
import { named } from "./talk.js";

type Name =
  | "blueprint.rename" | "blueprint.set_instructions" | "blueprint.set_opening" | "blueprint.set_fields"
  | "blueprint.add_tool" | "blueprint.remove_tool";
/** A function of the factory with its arguments, ready to be asked for. `replaces` is what stood there before. */
export type Call = { [N in Name]: { function: N; arguments: Body<N> } }[Name];
/** One part of the agent: what is in it now and was not before, and what is no longer in it. */
export type Change = { what: string; now: string[]; gone: string[] };

type Detail = Body<"blueprint.set_fields">["fields"][number];
type Use = Pick<Body<"blueprint.add_tool">, "fixed" | "approver" | "at_most" | "label">;

const TOLD = "What it is told";
const tool = (name: string): string => `Tool: ${named(name)}`;

const question = ({ question, answer, exact }: Question): string =>
  (answer ? `${question} → ${answer}${exact ? " (word for word)" : ""}` : question);

function detail({ name, type = "text", required, hint }: Detail): string {
  const more = [type === "text" ? "" : kindOf(type), required ? "" : "not required", hint ?? ""].filter(Boolean).join(", ");
  return more ? `${name}: ${more}` : name;
}

const settings = ({ fixed, approver, at_most: most, label }: Use): string[] => [
  ...Object.entries(fixed ?? {}).map(([name, value]) => `${name}: ${typeof value === "string" ? value : JSON.stringify(value)}`),
  `Who says yes each time: ${whose(approver ?? NOBODY)}`,
  ...(most ? [`At most ${most === 1 ? "once" : `${most} times`} in one conversation`] : []),
  ...(label ? [`Its title for the visitor: ${label}`] : []),
];

/** Each part that a call changes, with what stood there before and what stands there after it. */
function parts(call: Call): [what: string, before: string[], after: string[]][] {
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
export const names = (call: Call): string => parts(call).map(([what]) => what).join(", ");

/** `added` and `removed` are the sentences that are new in the instructions, and gone. A first version is new as a whole. */
export function changes(calls: Call[], added: string[], removed: string[]): Change[] {
  return calls.flatMap(parts).map(([what, before, after]) => {
    const [now, gone] = what === TOLD && before[0]
      ? [added, removed] : [after.filter((each) => !before.includes(each)), before.filter((each) => !after.includes(each))];
    return { what, now: now.filter(Boolean), gone: gone.filter(Boolean) };
  }).filter(({ now, gone }) => now.length + gone.length > 0);
}

/** What stands in the part of the agent that this call changes. */
export function there({ name, draft }: Blueprint, call: Call): unknown {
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
export function back(call: Call, left: any): Call {
  const { blueprint } = call.arguments;
  switch (call.function) {
    case "blueprint.rename":
      return { function: call.function, arguments: { blueprint, name: call.arguments.replaces!, replaces: left } };
    case "blueprint.set_instructions":
      return { function: call.function, arguments: { blueprint, text: call.arguments.replaces!, replaces: left } };
    case "blueprint.set_opening":
      return { function: call.function, arguments: { blueprint, ...call.arguments.replaces!, replaces: left } };
    case "blueprint.set_fields":
      return { function: call.function, arguments: { blueprint, fields: call.arguments.replaces!, replaces: left } };
    default: {
      const { tool, replaces: use } = call.arguments;
      if (!use) return { function: "blueprint.remove_tool", arguments: { blueprint, tool, replaces: left } };
      const { version, fixed, approver, at_most, label } = use;
      const before = { version, fixed: fixed ?? {}, approver: approver ?? NOBODY, at_most: at_most ?? null, label: label ?? null };
      return { function: "blueprint.add_tool", arguments: { blueprint, tool, ...before, replaces: left } };
    }
  }
}
