/**
 * The wizard: a conversation in which a model sets up the agent. The person says what the agent should do. In each
 * round, the model changes the settings, and asks for what is missing. Once it has no more questions, it finds the agent
 * good enough to begin with.
 *
 * The program runs a round like an agent, so it can be stopped, and what it costs is on the record. What comes of it is
 * a list of calls. The page makes them at once: visitors get nothing of it before a person publishes the agent, and that
 * person sees everything that has changed, and can take the last round back.
 */
import { back, changes, names } from "./changes.js";
import { isBlank, label } from "./form.js";
import { button, h, resting, show, small } from "./parts.js";
import { cost, isLive, onEnter, sends } from "./talk.js";
import { standing } from "./words.js";
/** The execution layer calls each version of the wizard by a name that begins like this. */
export const WIZARD = "wizard@";
const FIRST = "What should your agent do? Tell me in your own words, in any language: what your business does, what visitors want "
    + "from it, what the agent has to know, such as prices and opening hours, and what you want to know from a visitor. I set it "
    + "up, and then I ask you for what is missing.";
const LATER = "What should be different? Tell me in your own words, in any language. I change it in the settings, and what you do "
    + "not name stays as it is.";
const EXAMPLE = "For example: We repair bicycles in the old town, Tuesday to Saturday from 10 to 18. A check-up costs 45 euros. The "
    + "chat should answer questions and take requests for repairs. We need to know what is wrong with the bicycle.";
const nameOf = (blueprint) => `chat ${blueprint ?? "new"}`;
/** The conversation about this agent begins with these words, once it is on the screen. */
export function prepare(blueprint, text) {
    sessionStorage.setItem(nameOf(blueprint), JSON.stringify({ rounds: [], later: false, text, answers: [] }));
}
const paragraph = (words, className = "") => h("p", { className, textContent: words });
const list = (words, items) => items.length === 0 ? [] : [paragraph(words), h("ul", {}, ...items.map((item) => h("li", { textContent: item })))];
export class Wizard {
    blueprint;
    does;
    node;
    kept;
    log = h("div", { className: "log", role: "log", ariaLabel: "Building the agent", tabIndex: 0 });
    text = h("textarea", { ariaLabel: "What you say to the wizard", maxLength: 10_000 });
    go = h("button", { textContent: "Send" });
    rest;
    sending = null; // the answers of a round that the program does not know yet
    making = false; // whether calls are on their way
    record = null; // of the round that is running
    trouble = ""; // why the last round has brought nothing
    provider = null; // whose key is missing
    blank = true; // whether the agent has nothing in it yet
    follow = false; // whether the person waits here for what comes
    drawn = "";
    constructor(blueprint, does) {
        this.blueprint = blueprint;
        this.does = does;
        const kept = JSON.parse(sessionStorage.getItem(nameOf(blueprint)) ?? "null");
        this.kept = kept ?? { rounds: [], later: false, text: "", answers: [] };
        this.text.value = this.kept.text;
        this.text.oninput = () => this.keep({ text: this.text.value });
        const form = h("form", {}, this.text, this.go);
        const byHand = does.byHand;
        this.node = h("div", { className: "building" }, this.log, form);
        if (byHand)
            this.node.append(h("p", { className: "who" }, "Or do it without me: ", button("Fill in the settings yourself", byHand, "link")));
        sends(form, this.text, () => this.send());
        this.rest = resting(this.log);
    }
    keep(more) {
        sessionStorage.setItem(nameOf(this.blueprint), JSON.stringify(Object.assign(this.kept, more)));
    }
    /** Whether anything was said here. */
    get begun() {
        return this.kept.rounds.length > 0;
    }
    /** The round whose end is not known yet, or whose calls are not made yet. */
    get running() {
        const last = this.kept.rounds.at(-1);
        return last && !last.made ? last.run : null;
    }
    /** Whether the wizard may change something now. Until it is done, the rest of the form keeps still. */
    get busy() {
        return this.sending !== null || this.making || this.running !== null;
    }
    focus() {
        (this.log.querySelector("textarea") ?? this.text).focus();
    }
    /** The conversation has come on the screen. */
    shown() {
        this.log.scrollTop = this.log.scrollHeight;
    }
    // ------------------------------------------------------------------------- one round
    async send() {
        if (this.busy || this.provider !== null)
            return;
        const { rounds, answers } = this.kept;
        const said = this.text.value.trim();
        const open = (rounds.at(-1)?.result?.ask ?? []).map((each, i) => ({ ...each, answer: (answers[i] ?? "").trim() }));
        if (!said && !open.some((each) => each.answer))
            return this.text.focus();
        const earlier = rounds.flatMap((each) => each.answers);
        [this.sending, this.trouble, this.follow] = [open, "", true];
        this.draw();
        await this.does.attempt(this.node, async () => {
            try {
                const run = await this.does.begin(said, [
                    ...earlier.map((each) => ({ ...each, earlier: true })), ...open.map((each) => ({ ...each, earlier: false })),
                ]);
                this.record = null;
                this.follow &&= run !== null; // or else the person goes on in the chat of the new agent
                this.text.value = "";
                this.keep({
                    rounds: run === null ? [] : [...rounds, { said, answers: open, run }], later: rounds.length > 0 ? this.kept.later : !this.blank,
                    text: "", answers: [],
                });
            }
            finally {
                this.sending = null;
                this.draw();
            }
        });
    }
    /** What the program says about the round that is `running`. Null: it does not know it any more. */
    hear(record) {
        this.record = record;
        if (record === null)
            this.giveBack("The program does not know this round any more.");
        else if (record.state === "FAILED")
            this.giveBack(`That did not work: ${record.result.reason}.`);
        else if (!isLive(record) && record.state !== "COMPLETED")
            this.giveBack("Stopped. Nothing has changed.");
        else if (record.state === "COMPLETED" && !this.making)
            void this.arrive(record);
    }
    /** Nothing came of a round, so the person can say the same again, or something else. */
    giveBack(why) {
        const { said, answers } = this.kept.rounds.pop();
        this.text.value = [said, this.text.value].filter(Boolean).join("\n");
        this.trouble = `${why} What you wrote is still here.`;
        this.keep({ text: this.text.value, answers: answers.map((each) => each.answer) });
    }
    async arrive(record) {
        const [round, result] = [this.kept.rounds.at(-1), record.result];
        const made = await this.make(result.calls);
        Object.assign(round, { result, made, cost: cost(record) });
        this.keep({});
        this.draw();
    }
    async make(calls) {
        this.making = true;
        try {
            return await this.does.make(calls);
        }
        finally {
            this.making = false;
        }
    }
    /** Take back what the last round has changed. What somebody has changed since stays. */
    async undo(round) {
        const done = round.result.calls.flatMap((call, i) => {
            const made = round.made[i];
            return "left" in made ? [back(call, made.left)] : [];
        });
        await this.does.attempt(this.log, async () => {
            const made = await this.make(done);
            round.undone = done.filter((_, i) => "refused" in made[i]).map(names);
            this.keep({});
            this.draw();
        });
    }
    // ------------------------------------------------------------------- what is on the screen
    /** `agent` is null for a new one, which does not exist yet. */
    update(agent, there) {
        const model = there?.models.find((each) => each.name === there.defaults.model.name);
        this.provider = model && !model.key_stored ? model.provider : null;
        this.blank = agent === null || isBlank(agent);
        this.draw();
    }
    draw() {
        const { busy, record, sending, trouble, provider, running, kept: { rounds, later } } = this;
        const last = rounds.at(-1);
        const first = (begun(rounds) ? later : !this.blank) ? LATER : FIRST;
        const waits = record?.held ? `On hold: ${record.held}.` : record?.model?.no_answer ? standing(record) : "Thinking…";
        const items = [
            { key: `first ${first}`, draw: () => this.says(paragraph(first)) },
            ...rounds.flatMap((round) => [
                { key: `you ${round.run}`, draw: () => said(round.said, round.answers) },
                ...(round.made ? [{
                        key: JSON.stringify([round.run, round === last && !busy, round.undone]), draw: () => this.drawResult(round, round === last && !busy),
                    }] : []),
            ]),
            ...(sending ? [{ key: "you", draw: () => said(this.text.value.trim(), sending) }] : []),
            ...(busy ? [{ key: JSON.stringify([waits, running]), draw: () => this.drawWait(waits, running) }] : []),
            ...(trouble ? [{ key: `trouble ${trouble}`, draw: () => this.says(paragraph(trouble, "trouble")) }] : []),
            ...(provider ? [{ key: `key ${provider}`, draw: () => this.says(paragraph("I need a model to think with, and there is no key for it yet."), needsKey(provider)) }] : []),
        ];
        this.go.disabled = busy || provider !== null;
        const open = !busy && Boolean(last?.result?.ask.length);
        this.text.rows = begun(rounds) || !this.blank ? 3 : 7;
        this.text.placeholder = open ? "Or write everything here, also what should be different" : begun(rounds) || !this.blank
            ? "What should be different?" : EXAMPLE;
        const drawn = JSON.stringify([items.map((each) => each.key), this.blank]);
        if (drawn === this.drawn)
            return;
        if (this.drawn !== "")
            this.rest(); // a click was meant for what stood there before
        this.drawn = drawn;
        show(this.log, items, (each) => each.key, (each) => each.draw());
        this.shown();
        const at = document.activeElement;
        if (!busy && this.follow && (at === null || at === document.body || (this.node.contains(at) && !this.text.value)))
            this.focus();
        this.follow &&= busy;
    }
    says(...what) {
        return h("div", { className: "said agent" }, small("The wizard"), ...what);
    }
    drawWait(words, run) {
        const stop = button("Stop", () => this.does.attempt(this.log, () => this.does.stop(run)));
        return this.says(paragraph(words), ...(run === null ? [] : [h("div", { className: "buttons" }, stop)]));
    }
    /** What came of a round. If it is the last one, the person can go on from there. */
    drawResult(round, last) {
        const { result, made, undone, cost } = round;
        const { calls, added, removed, left, cannot, say, ask, enough } = result;
        const done = calls.filter((_, i) => "left" in made[i]);
        const refused = calls.flatMap((call, i) => {
            const it = made[i];
            return "refused" in it ? [`${names(call)}: ${it.refused}`] : [];
        });
        const all = changes(done, added, removed);
        const place = this.says(...(say ? [paragraph(say, "text")] : []));
        if (all.length > 0) {
            place.append(paragraph(undone ? "You have taken this back:" : "This is in the settings now:"), h("dl", { className: undone ? "changes undone" : "changes" }, ...all.flatMap(({ what, now, gone }) => [
                h("dt", { textContent: what }),
                h("dd", {}, ...gone.map((each) => h("del", { textContent: each })), ...now.map((each) => h("div", { textContent: each }))),
            ])));
            if (last && !undone) {
                place.append(h("div", { className: "buttons" }, button("Undo these changes", () => this.undo(round)), small("Visitors get them once you publish the agent.")));
            }
        }
        else if (!this.blank)
            place.append(paragraph("Nothing has changed in the settings."));
        place.append(...list("This stays as it is now, because somebody has changed it since:", undone ?? []), ...list("This did not work:", refused), ...list("This is not in the settings:", left), ...list("This is not possible:", cannot));
        if (ask.length > 0)
            place.append(...(last ? this.drawQuestions(ask) : [h("ol", {}, ...ask.map((each) => h("li", { textContent: each.question })))]));
        else if (last && !this.blank) {
            place.append(paragraph(`${enough ? "I think this is good enough to begin with, and I have no more questions." : "I have asked all my questions."} `
                + "Now write to the agent under “Try it”, as a visitor would. If something is not right, tell me here."), h("div", { className: "buttons" }, button("Look at the settings", () => this.does.turn("settings")), button("Go on to publishing", () => this.does.turn("publish"))));
        }
        if (cost)
            place.append(small(cost));
        return place;
    }
    drawQuestions(ask) {
        const boxes = ask.map((_, i) => {
            const box = h("textarea", { rows: 1, maxLength: 2000, value: this.kept.answers[i] ?? "" });
            box.oninput = () => this.keep({ answers: boxes.map((each) => each.value) });
            onEnter(box, () => (i + 1 < boxes.length ? boxes[i + 1].focus() : this.send()));
            return box;
        });
        return [
            paragraph(ask.length > 1 ? "I still have these questions. Answer what you like, and leave out the rest:" : "I still have a question:"),
            ...ask.map((each, i) => label(ask.length > 1 ? `${i + 1}. ${each.question}` : each.question, boxes[i])),
        ];
    }
}
const begun = (rounds) => rounds.length > 0;
/** What the person has written in a round. */
function said(words, answers) {
    return h("div", { className: "said you" }, small("You"), ...answers.filter((each) => each.answer).flatMap((each) => [small(each.question), paragraph(each.answer, "text")]), ...(words ? [paragraph(words, "text")] : []));
}
export const needsKey = (provider) => h("p", { className: "who" }, "To store a key, run this in the terminal: ", h("code", { textContent: `uv run arrokothi key ${provider}` }));
