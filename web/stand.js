/**
 * A small stand-in for a browser: elements and clicks, for the tests of the built pages. The idea comes from Gemini's
 * security review. It knows nothing about layout.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

export const PAGE = new URL("../src/arrokothi/service/page/", import.meta.url);

/** What a browser takes for a number. */
const isNumber = (words) => /^-?(\d+(\.\d+)?|\.\d+)(e[-+]?\d+)?$/i.test(words) && Number.isFinite(Number(words));

/** An element: what it holds, and what a click on it does. */
export class Stand {
  constructor(tag = "") { this.tag = tag; }

  #value = "";
  nodes = []; parentElement = null; dataset = {}; names = new Set(); listeners = []; changes = []; onclick = null;
  hidden = false; disabled = false; checked = false; open = false; scrollTop = 0; scrollHeight = 0; clientHeight = 0;
  /** Of a choice: one of its options, and the first one until somebody chooses. */
  get value() { return this.tag === "select" ? this.#chosen()?.value ?? "" : this.#value; }
  /** A browser keeps one kind of line end, none in an input, and nothing at all of what is no number. */
  set value(value) {
    const words = String(value).replace(/\r\n?/g, "\n");
    const one = this.tag === "input" ? words.replaceAll("\n", "") : words;
    this.#value = this.type === "number" && !isNumber(one) ? "" : one;
  }
  #chosen() { return this.children.find((each) => each.value === this.#value) ?? this.children[0]; }
  get className() { return [...this.names].join(" "); }
  set className(words) { this.names = new Set(words.split(" ").filter(Boolean)); }
  get classList() {
    const names = this.names;
    return {
      add: (name) => names.add(name), remove: (name) => names.delete(name), contains: (name) => names.has(name),
      toggle: (name, on) => (on ? names.add(name) : names.delete(name)),
    };
  }
  get children() { return this.nodes.filter((node) => node instanceof Stand); }
  get lastElementChild() { return this.children.at(-1) ?? null; }
  get textContent() { return this.nodes.map((node) => node.textContent ?? node).join(""); }
  set textContent(words) { this.replaceChildren(words); }
  append(...nodes) {
    for (const node of nodes) {
      if (node instanceof Stand) { node.remove(); node.parentElement = this; }
      this.nodes.push(node);
    }
  }
  replaceChildren(...nodes) { this.children.forEach((child) => child.remove()); this.nodes = []; this.append(...nodes); }
  /** Whoever writes in something that goes loses the cursor, also if it comes back at once. */
  remove() {
    if (globalThis.document?.activeElement && this.contains(document.activeElement)) document.activeElement = null;
    this.parentElement?.nodes.splice(this.parentElement.nodes.indexOf(this), 1);
    this.parentElement = null;
  }
  querySelectorAll(what) {
    const wanted = what.split(", ");
    const fits = (each) => wanted.some((one) => (one.startsWith(".") ? each.names.has(one.slice(1)) : each.tag === one));
    return this.children.flatMap((child) => [...(fits(child) ? [child] : []), ...child.querySelectorAll(what)]);
  }
  querySelector(what) { return this.querySelectorAll(what)[0] ?? null; }
  contains(node) { return node === this || this.children.some((child) => child.contains(node)); }
  setAttribute() {}
  /** What the browser calls the active element. The test says when somebody leaves it. */
  focus() { document.activeElement = this; }
  blur() { document.activeElement = null; }
  select() {}
  reportValidity() { return true; }
  addEventListener(kind, listener, first) {
    if (kind === "change") return void this.changes.push(listener);
    assert.deepEqual([kind, first], ["click", true]);
    this.listeners.push(listener);
  }
  /** Somebody writes this into an input, or chooses it, and goes on to the next one. If the page would read the same as
   * before, a browser calls that no change. */
  enter(value) {
    const holds = typeof value === "boolean" ? "checked" : "value";
    const before = this[holds];
    this[holds] = value;
    document.activeElement = null;
    if (this[holds] === before) return;
    for (let at = this; at !== null; at = at.parentElement) {
      at.changes.forEach((listener) => listener());
      at.onchange?.();
    }
  }
  /** A mouse, a finger or a key: for a button, a browser makes a click of each. Who listens around it hears it first. */
  click() {
    if (this.disabled) return;
    const around = [];
    for (let at = this; at !== null; at = at.parentElement) around.unshift(at);
    let stopped = false;
    for (const listener of around.flatMap((each) => each.listeners)) listener({ stopPropagation: () => (stopped = true) });
    if (!stopped) this.onclick?.({});
  }
}

/** The elements of a page that have an id. */
export function elements(file) {
  const ids = {};
  for (const [tag, name, id] of readFileSync(new URL(file, PAGE), "utf8").matchAll(/<(\w+)[^>]* id="([^"]+)"[^>]*>/g)) {
    ids[id] = Object.assign(new Stand(name), { hidden: tag.includes(" hidden"), disabled: tag.includes(" disabled") });
  }
  return ids;
}

/** Give the next page these globals. */
export function stand(globals) {
  for (const [name, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
}

/** Wait until the page has done everything that it can do without time passing. */
export async function settled() {
  for (let i = 0; i < 5; i++) await new Promise(setImmediate);
}

export async function press(place, label) {
  const found = place.querySelectorAll("button").find((each) => each.textContent === label);
  assert.ok(found, `no button "${label}"`);
  found.click();
  await settled();
}

let loaded = 0;

/**
 * The owner's page with these answers. An answer may be a function, and a `Response` or an error in it is one. `kept` is
 * what the browser's tab remembers, and `browser` what the browser does.
 */
export async function ownersPage(t, answers, kept = new Map(), browser = new Map([["view", "conversations"]])) {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const ids = elements("index.html");
  ids["inbox"].append(ids["waiting"], ids["emails"]);
  new Stand().append(ids["end"]);
  const all = {
    "/lab/about": { blueprint: "lead-agent@2", model: null, test_emails: false },
    "/v1/execution.list": { executions: [] }, "/v1/approval.list": { approvals: [] }, "/v1/blueprint.list": { blueprints: [] },
    "/v1/execution.stream": () => new Promise(() => {}), ...answers,
  };
  const asked = [];
  const fetch = async (path, { body }) => {
    asked.push([path, body]);
    const answer = await (typeof all[path] === "function" ? all[path](JSON.parse(body)) : all[path]);
    return answer instanceof Response ? answer : { ok: true, status: 200, json: async () => answer };
  };
  const storage = (map) => ({ getItem: (name) => map.get(name) ?? null, setItem: (name, value) => map.set(name, value) });
  const globals = {
    fetch, window: {}, navigator: {}, location: { hash: `#${"k".repeat(43)}` }, history: { replaceState() {} },
    sessionStorage: storage(kept), localStorage: storage(browser),
    document: {
      hidden: false, title: "", getElementById: (id) => ids[id], createElement: (tag) => new Stand(tag),
    },
  };
  stand(globals);
  await import(new URL(`page.js?${++loaded}`, PAGE));
  await settled();
  return {
    ids, all, kept, browser,
    asked: (path) => asked.filter(([each]) => each === path).map(([, body]) => body),
    cards: () => ids["waiting"].children,
    pass: async (ms) => { t.mock.timers.tick(ms); await settled(); },
    press,
  };
}
