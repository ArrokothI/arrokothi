/** What the owner's page and the visitor's chat window share: making elements, and keeping them still. */
import { type Change } from "./changes.js";
import { argumentsOf, exact } from "./words.js";

const REST = 700; // milliseconds in which a button that has just come or moved takes no click

export const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

export const button = (label: string, press: (self: HTMLButtonElement) => unknown, className = ""): HTMLButtonElement => {
  const self = h("button", { type: "button", className, textContent: label });
  self.onclick = () => press(self);
  return self;
};

export const small = (words: string): HTMLElement => h("p", { className: "who", textContent: words });

/** Show these items, and leave alone what has not changed: somebody may be typing there. */
export function show<T>(place: HTMLElement, items: T[], key: (item: T) => string, draw: (item: T) => HTMLElement): void {
  const before = new Map([...place.children].map((child) => [(child as HTMLElement).dataset["key"]!, child as HTMLElement]));
  const keys = items.map(key);
  if (keys.length === before.size && keys.every((name) => before.has(name))) return;
  place.replaceChildren(
    ...items.map((item, i) => {
      const node = before.get(keys[i]!) ?? draw(item);
      node.dataset["key"] = keys[i]!;
      return node;
    }),
  );
}

export function time(at: string): string {
  const date = new Date(at);
  const today = date.toDateString() === new Date().toDateString();
  return date.toLocaleString([], today ? { timeStyle: "short" } : { dateStyle: "medium", timeStyle: "short" });
}

/** A person's request for an action, whole and exact. `fixed` names the arguments that the blueprint fixed. */
export function drawRequest(request: unknown, fixed: string[] = []): HTMLElement {
  const rows = argumentsOf(request, fixed).flatMap((item) => [
    h("dt", {}, exact(item.name), item.fixed ? h("span", { className: "fixed", textContent: "fixed by the blueprint" }) : ""),
    h("dd", { textContent: exact(item.value) }),
  ]);
  return h("dl", {}, ...rows);
}

/** What is new and what is gone, place by place. As in a request, characters that nobody could see are written out. */
export function drawChanges(all: Change[]): HTMLElement {
  const lines = (tag: "del" | "div", some: string[]): HTMLElement[] => some.map((each) => h(tag, { textContent: exact(each) }));
  return h("dl", { className: "changes" }, ...all.flatMap(({ what, now, gone }) => [
    h("dt", { textContent: what }), h("dd", {}, ...lines("del", gone), ...lines("div", now)),
  ]));
}

/**
 * Returns what to call when something in this place has moved. For a moment it then takes no click or key, which was
 * meant for what stood there before.
 */
export function resting(place: HTMLElement): () => void {
  let timer = 0;
  place.addEventListener("click", (event) => {
    if (place.classList.contains("resting")) event.stopPropagation(); // before it reaches a button
  }, true);
  return () => {
    place.classList.add("resting");
    clearTimeout(timer);
    timer = setTimeout(() => place.classList.remove("resting"), REST);
  };
}
