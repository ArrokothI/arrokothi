/**
 * What the page says about the Kernel's record, as plain functions.
 *
 * What an agent or a visitor wrote is only ever shown as their words. What became of an action is said here, from the
 * record alone (docs/architecture/rules/runtime-patterns.md, "Telling the system's words from other people's").
 */
import type { components } from "./api.js";

type Schemas = components["schemas"];
export type Execution = Schemas["Execution"];
export type Summary = Schemas["ExecutionSummary"];
export type Action = Schemas["Action"];
export type ActionState = Schemas["ActionState"];

export type Entry =
  | { who: "you" | "agent"; position: number; at: string; text: string }
  | { who: "greeting"; position: number; text: string }
  | { who: "record"; position: number; at: string; action: Action }
  | { who: "fields"; position: number; at: string; payload: unknown };

/** A payload as text: the words of a message, or the JSON of anything else. */
export function text(payload: unknown): string {
  const words = payload !== null && typeof payload === "object" && "text" in payload ? payload.text : payload;
  return typeof words === "string" ? words : JSON.stringify(payload);
}

/** One conversation in the order in which the Kernel accepted it, with the newest fields that the agent saved. */
export function timeline(record: Execution): Entry[] {
  const said = record.events
    .filter((event) => event.source === "input")
    .map((event) => ({ who: "you" as const, position: event.position, at: event.accepted_at, text: text(event.payload) }));
  const answered = record.emissions.filter((output) => output.kind !== "fields").map((output) => ({
    who: "agent" as const, position: output.position, at: output.accepted_at, text: text(output.payload),
  }));
  const collected = record.emissions.filter((output) => output.kind === "fields").slice(-1).map((output) => ({
    who: "fields" as const, position: output.position, at: output.accepted_at, payload: output.payload,
  }));
  const done = record.actions.map((action) => ({
    who: "record" as const, position: action.position, at: action.created_at, action,
  }));
  return [...said, ...answered, ...collected, ...done].sort((a, b) => a.position - b.position);
}

/** The fields that an agent saved, as a person reads them. A value is null as long as nobody gave it. */
export function fieldsOf(payload: unknown): { name: string; value: string | null }[] {
  return (Array.isArray(payload) ? payload : []).map((field: { name?: unknown; value?: unknown } | null) => {
    const value = field?.value ?? null;
    return { name: text(field?.name ?? ""), value: value === null ? null : typeof value === "boolean" ? (value ? "yes" : "no") : text(value) };
  });
}

/** Whether a visitor of a website started this conversation, and not the person who tries the agent on this page. */
export const fromWebsite = (record: { principal: string }): boolean => record.principal.startsWith("site:");

/** What became of an action, in one sentence for the person who runs the agent. */
export function outcome(action: ActionState & { reason?: string | null; disputed?: boolean; simulated?: boolean }): string {
  const why = action.reason ? `: ${action.reason}` : "";
  const visitor = action.approver === "visitor";
  switch (action.state) {
    case "done":
      return action.simulated ? "Only simulated. Nothing went out." : "Done.";
    case "unknown":
      if (action.responsible !== "execution") return "Nobody can tell whether this happened. It is not tried again.";
      if (action.disputed) return "Trusted reports disagree about whether this happened.";
      return "Nobody knows whether this happened. You can settle it in the inbox.";
    case "not done":
      return (
        {
          denied: `Not done. ${visitor ? "The visitor" : "You"} said no.`,
          withdrawn: "Not done. The agent took it back.",
          cancelled: "Not done. The conversation ended first.",
          refused: `Not done. It is not allowed${why}.`,
        }[action.disposition] ?? "Not done. The service rejected it."
      );
    case "waits":
      if (action.disposition === "waiting for approval") return `Waits for ${visitor ? "the visitor's" : "your"} yes.`;
      return action.certainty === "may have run" ? "On its way. There is no answer yet." : "About to go out.";
  }
}

/** Where a conversation stands, if there is something to say about it. */
export function standing(record: Pick<Execution, "state" | "held" | "end_reason" | "model"> & { result?: unknown }): string {
  if (record.held) return `On hold: ${record.held}. You can end this conversation.`;
  const trouble = record.model?.no_answer;
  switch (record.state) {
    case "READY":
      return "Waits for the agent to start…";
    case "RUNNING":
      return trouble ? `The model gives no answer, and is asked again. ${trouble.reason ?? ""}` : "The agent is writing…";
    case "COMPLETED":
      return "This conversation is finished.";
    case "FAILED": {
      const result = record.result as { reason?: unknown } | null | undefined;
      return `This conversation failed: ${typeof result?.reason === "string" ? result.reason : "no reason was given"}`;
    }
    case "CANCELLED":
      return `This conversation was ended${record.end_reason ? ` (${record.end_reason})` : ""}.`;
    default:
      return "";
  }
}

/** One line about a conversation in the list. */
export function brief(summary: Summary): string {
  const last = summary.actions.at(-1);
  if (summary.held) return "On hold";
  if (summary.model?.no_answer) return "The model gives no answer";
  if (last && (last.state !== "done" || summary.state === "COMPLETED")) return outcome(last).split(".", 1)[0]!;
  if (summary.state === "WAITING") return fromWebsite(summary) ? "Waits for the visitor" : "Your turn";
  return { READY: "Waits for the agent", RUNNING: "Writing…", FAILED: "Failed" }[summary.state] ?? "Ended";
}

const BLANK = String.raw`\u2800\u{16fe4}\u{1d159}`; // Unicode counts these as signs: Braille, a filler, a note without a head
const HIDDEN = String.raw`[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}\p{Cn}\p{Default_Ignorable_Code_Point}${BLANK}]`;
const JOINED = ["Arab", "Syrc", "Deva", "Beng", "Guru", "Gujr", "Orya", "Taml", "Telu", "Knda", "Mlym", "Sinh", "Khmr", "Mymr"];
const LETTER = String.raw`[[\p{L}\p{M}]&&[${JOINED.map((script) => String.raw`\p{scx=${script}}`).join("")}]]`;
const EMOJI = String.raw`\p{RGI_Emoji}[\ufe0e\ufe0f]?|\p{Extended_Pictographic}[\ufe0e\ufe0f]`;
const SIGNS = new RegExp(String.raw`(${EMOJI}|(?<=${LETTER})[\u200c\u200d](?=${LETTER}))|${HIDDEN}`, "gv");

/**
 * A text with its invisible characters made visible, so that a yes covers nothing that nobody could see.
 *
 * They stay as they are only where one sees what they do: inside an emoji, and between two letters of a script that
 * joins its letters.
 */
export function exact(words: string): string {
  const mark = (sign: string): string => `⟨U+${sign.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}⟩`;
  return words.replace(SIGNS, (sign, seen?: string) => (seen || sign === "\n" || sign === "\t" ? sign : mark(sign)));
}

/** The arguments of a request, in the order in which a person reads them: fixed ones first, long texts last. */
export function argumentsOf(request: unknown, fixed: string[] = []): { name: string; value: string; fixed: boolean }[] {
  const all = request !== null && typeof request === "object" ? Object.entries(request) : [["request", request] as const];
  return all
    .map(([name, value]) => ({
      name, value: typeof value === "string" ? value : JSON.stringify(value, null, 2), fixed: fixed.includes(name),
    }))
    .sort((a, b) => rank(a) - rank(b));
}

const rank = (item: { value: string; fixed: boolean }): number => (item.fixed ? 0 : item.value.includes("\n") ? 2 : 1);

/** Take the whole events out of what a stream has brought so far. */
export function events(received: string): { events: { name: string; id: number }[]; rest: string } {
  const blocks = received.split("\n\n");
  const rest = blocks.pop() ?? "";
  const found = blocks.flatMap((block) => {
    const fields = new Map(block.split("\n").map((line) => [line.split(": ", 1)[0]!, line.slice(line.indexOf(": ") + 2)]));
    const name = fields.get("event");
    return name === undefined ? [] : [{ name, id: Number(fields.get("id") ?? 0) }];
  });
  return { events: found, rest };
}
