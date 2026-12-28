import { $, button, h } from "./parts.js";
export const KEY = /^#([A-Za-z0-9_-]{43})$/;
export class Refusal extends Error {
}
export class NoAnswer extends Error {
}
/** The key of the private link. It leaves the address bar at once, and stays in this tab. */
export function signIn() {
    const found = KEY.exec(location.hash);
    if (found) {
        sessionStorage.setItem("key", found[1]);
        history.replaceState(null, "", "/");
    }
    return sessionStorage.getItem("key");
}
export async function request(method, path, body, signal) {
    let reply;
    try {
        reply = await fetch(path, {
            method, signal: signal ?? null, credentials: "omit", redirect: "error",
            headers: { Authorization: `Bearer ${sessionStorage.getItem("key")}`, "Content-Type": "application/json" },
            body: body === undefined ? null : JSON.stringify(body),
        });
    }
    catch {
        throw new NoAnswer();
    }
    if (reply.ok)
        return reply;
    if (reply.status >= 500)
        throw new NoAnswer();
    if (reply.status === 401)
        signedOut();
    const problem = (await reply.json().catch(() => null));
    throw new Refusal(problem?.why ?? (reply.status === 413 ? "this is too long" : `the program refused it (${reply.status})`));
}
export async function ask(name, body) {
    const reply = await request("POST", `/v1/${name}`, body);
    return reply.json().catch(() => Promise.reject(new NoAnswer()));
}
/** Ask until there is an answer. Only for a request that does no more when it comes twice. */
export async function insist(name, body) {
    for (let pause = 250;; pause = Math.min(pause * 2, 4000)) {
        try {
            return await ask(name, body);
        }
        catch (error) {
            if (!(error instanceof NoAnswer))
                throw error;
            silent(true);
            await new Promise((done) => setTimeout(done, pause));
        }
    }
}
/** Do one thing once: the same request with the same key, until there is an answer. */
export const act = (name, body) => insist(name, { ...body, request_key: crypto.randomUUID() });
// ------------------------------------------------------------------------- saying it
export function silent(yes) {
    $("silent").hidden = !yes;
}
export function signedOut() {
    sessionStorage.removeItem("key");
    $("app").hidden = true;
    $("signed-out").hidden = false;
}
export function notice(words) {
    $("notice").hidden = words === "";
    $("notice").replaceChildren(h("p", { textContent: words }), button("OK", () => notice("")));
}
export const why = (error) => (error instanceof Error && error.message ? error.message : String(error));
/** Run `load` again and again as long as somebody asks for it meanwhile, but never twice at the same time. */
export function refreshing(load) {
    let [loading, again] = [false, false];
    return async () => {
        again = true;
        if (loading)
            return;
        loading = true;
        try {
            while (again) {
                again = false;
                await load();
            }
            silent(false);
        }
        catch (error) {
            if (error instanceof NoAnswer)
                silent(true);
            else
                notice(why(error));
        }
        finally {
            loading = false;
        }
    };
}
/** Do something for a person, with the buttons of this place locked until there is an answer. Then look again. */
export async function attempt(place, doing, refresh) {
    const buttons = [...place.querySelectorAll("button")];
    buttons.forEach((each) => (each.disabled = true));
    notice("");
    try {
        await doing();
    }
    catch (error) {
        notice(why(error));
    }
    finally {
        buttons.forEach((each) => (each.disabled = false));
    }
    await refresh();
}
