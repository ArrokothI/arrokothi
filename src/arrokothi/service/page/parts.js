import { argumentsOf, exact } from "./words.js";
const REST = 700; // milliseconds in which a button that has just come or moved takes no click
export const $ = (id) => document.getElementById(id);
export function h(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
}
export const button = (label, press, className = "") => {
    const self = h("button", { type: "button", className, textContent: label });
    self.onclick = () => press(self);
    return self;
};
export const small = (words) => h("p", { className: "who", textContent: words });
/** Show these items, and leave alone what has not changed: somebody may be typing there. */
export function show(place, items, key, draw) {
    const before = new Map([...place.children].map((child) => [child.dataset["key"], child]));
    const keys = items.map(key);
    if (keys.length === before.size && keys.every((name) => before.has(name)))
        return;
    place.replaceChildren(...items.map((item, i) => {
        const node = before.get(keys[i]) ?? draw(item);
        node.dataset["key"] = keys[i];
        return node;
    }));
}
export function time(at) {
    const date = new Date(at);
    const today = date.toDateString() === new Date().toDateString();
    return date.toLocaleString([], today ? { timeStyle: "short" } : { dateStyle: "medium", timeStyle: "short" });
}
/** A person's request for an action, whole and exact. `fixed` names the arguments that the blueprint fixed. */
export function drawRequest(request, fixed = []) {
    const rows = argumentsOf(request, fixed).flatMap((item) => [
        h("dt", {}, exact(item.name), item.fixed ? h("span", { className: "fixed", textContent: "fixed by the blueprint" }) : ""),
        h("dd", { textContent: exact(item.value) }),
    ]);
    return h("dl", {}, ...rows);
}
/** What is new and what is gone, place by place. As in a request, characters that nobody could see are written out. */
export function drawChanges(all) {
    const lines = (tag, some) => some.map((each) => h(tag, { textContent: exact(each) }));
    return h("dl", { className: "changes" }, ...all.flatMap(({ what, now, gone }) => [
        h("dt", { textContent: what }), h("dd", {}, ...lines("del", gone), ...lines("div", now)),
    ]));
}
/**
 * Returns what to call when something in this place has moved. For a moment it then takes no click or key, which was
 * meant for what stood there before.
 */
export function resting(place) {
    let timer = 0;
    place.addEventListener("click", (event) => {
        if (place.classList.contains("resting"))
            event.stopPropagation(); // before it reaches a button
    }, true);
    return () => {
        place.classList.add("resting");
        clearTimeout(timer);
        timer = setTimeout(() => place.classList.remove("resting"), REST);
    };
}
