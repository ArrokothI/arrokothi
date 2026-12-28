/** Asking the program, and saying so when it does not answer or refuses. All parts of the owner's page share this. */
import type { paths } from "./api.js";
import { $, button, h } from "./parts.js";

type NameOf<Path> = Path extends `/v1/${infer Name}` ? Name : never;
export type Name = NameOf<keyof paths>;
type Post<N extends Name> = paths[`/v1/${N}`]["post"];
export type Body<N extends Name> = NonNullable<Post<N>["requestBody"]>["content"]["application/json"];
export type Answer<N extends Name> =
  Post<N>["responses"][200]["content"] extends { "application/json": infer A } ? A : never;

export const KEY = /^#([A-Za-z0-9_-]{43})$/;

export class Refusal extends Error {}
export class NoAnswer extends Error {}

/** The key of the private link. It leaves the address bar at once, and stays in this tab. */
export function signIn(): string | null {
  const found = KEY.exec(location.hash);
  if (found) {
    sessionStorage.setItem("key", found[1]!);
    history.replaceState(null, "", "/");
  }
  return sessionStorage.getItem("key");
}

export async function request(method: "GET" | "POST", path: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
  let reply: Response;
  try {
    reply = await fetch(path, {
      method, signal: signal ?? null, credentials: "omit", redirect: "error",
      headers: { Authorization: `Bearer ${sessionStorage.getItem("key")}`, "Content-Type": "application/json" },
      body: body === undefined ? null : JSON.stringify(body),
    });
  } catch {
    throw new NoAnswer();
  }
  if (reply.ok) return reply;
  if (reply.status >= 500) throw new NoAnswer();
  if (reply.status === 401) signedOut();
  const problem = (await reply.json().catch(() => null)) as { why?: string } | null;
  throw new Refusal(problem?.why ?? (reply.status === 413 ? "this is too long" : `the program refused it (${reply.status})`));
}

export async function ask<N extends Name>(name: N, body: Body<N>): Promise<Answer<N>> {
  const reply = await request("POST", `/v1/${name}`, body);
  return reply.json().catch(() => Promise.reject(new NoAnswer()));
}

/** Ask until there is an answer. Only for a request that does no more when it comes twice. */
export async function insist<N extends Name>(name: N, body: Body<N>): Promise<Answer<N>> {
  for (let pause = 250; ; pause = Math.min(pause * 2, 4000)) {
    try {
      return await ask(name, body);
    } catch (error) {
      if (!(error instanceof NoAnswer)) throw error;
      silent(true);
      await new Promise((done) => setTimeout(done, pause));
    }
  }
}

/** Do one thing once: the same request with the same key, until there is an answer. */
export const act = <N extends Name>(name: N, body: Omit<Body<N>, "request_key">): Promise<Answer<N>> =>
  insist(name, { ...body, request_key: crypto.randomUUID() } as unknown as Body<N>);

// ------------------------------------------------------------------------- saying it

export function silent(yes: boolean): void {
  $("silent").hidden = !yes;
}

export function signedOut(): void {
  sessionStorage.removeItem("key");
  $("app").hidden = true;
  $("signed-out").hidden = false;
}

export function notice(words: string): void {
  $("notice").hidden = words === "";
  $("notice").replaceChildren(h("p", { textContent: words }), button("OK", () => notice("")));
}

export const why = (error: unknown): string => (error instanceof Error && error.message ? error.message : String(error));

/** Run `load` again and again as long as somebody asks for it meanwhile, but never twice at the same time. */
export function refreshing(load: () => Promise<void>): () => Promise<void> {
  let [loading, again] = [false, false];
  return async () => {
    again = true;
    if (loading) return;
    loading = true;
    try {
      while (again) {
        again = false;
        await load();
      }
      silent(false);
    } catch (error) {
      if (error instanceof NoAnswer) silent(true);
      else notice(why(error));
    } finally {
      loading = false;
    }
  };
}

/** Do something for a person, with the buttons of this place locked until there is an answer. Then look again. */
export async function attempt(place: HTMLElement, doing: () => Promise<unknown>, refresh: () => Promise<void>): Promise<void> {
  const buttons = [...place.querySelectorAll("button")];
  buttons.forEach((each) => (each.disabled = true));
  notice("");
  try {
    await doing();
  } catch (error) {
    notice(why(error));
  } finally {
    buttons.forEach((each) => (each.disabled = false));
  }
  await refresh();
}
