/**
 * A small stand-in for a browser: elements and clicks, for the tests of the built pages. The idea comes from Gemini's
 * security review. It knows nothing about layout.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

export const PAGE = new URL("../src/arrokothi/service/page/", import.meta.url);

/** An element: what it holds, and what a click on it does. */
export class Stand {
  constructor(tag = "") { this.tag = tag; }

  nodes = []; parentElement = null; dataset = {}; names = new Set(); listeners = []; onclick = null;
  hidden = false; disabled = false; value = ""; scrollTop = 0; scrollHeight = 0; clientHeight = 0;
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
  remove() {
    this.parentElement?.nodes.splice(this.parentElement.nodes.indexOf(this), 1);
    this.parentElement = null;
  }
  querySelectorAll(what) {
    const fits = (each) => (what.startsWith(".") ? each.names.has(what.slice(1)) : each.tag === what);
    return this.children.flatMap((child) => [...(fits(child) ? [child] : []), ...child.querySelectorAll(what)]);
  }
  querySelector(what) { return this.querySelectorAll(what)[0] ?? null; }
  setAttribute() {}
  focus() {}
  reportValidity() { return true; }
  addEventListener(kind, listener, first) { assert.deepEqual([kind, first], ["click", true]); this.listeners.push(listener); }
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
