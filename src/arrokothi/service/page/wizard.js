import { ABOUT, isBlank, label } from "./form.js";
import { button, h, resting, show, small } from "./parts.js";
import { cost, isLive } from "./talk.js";
import { standing, text } from "./words.js";
/** The execution layer calls each version of the wizard by a name that begins like this. */
export const WIZARD = "wizard@";
const MOST_ANSWERS = 20; // that a run takes
const FIRST = {
    title: "Describe it, and get a first version",
    help: "A model reads this once, and fills in the form for you. You see everything before it is stored. Write what the agent "
        + "has to know, such as prices and opening hours, and what you want to know from a visitor.",
    example: "For example: We repair bicycles in the old town, Tuesday to Saturday from 10 to 18. A check-up costs 45 euros. "
        + "The chat should answer questions and take requests for repairs. We need to know what is wrong with the bicycle, and "
        + "when they can bring it.",
    words: "What should the agent do?", go: "Make a proposal",
};
const LATER = {
    title: "Say what should be different",
    help: "A model reads what you write here, and proposes changes in the form below. Whatever it does not name stays as it is, "
        + "word for word. It can add details and tools, but not change or remove them, or change how the chat begins. It says "
        + "when you have to do that yourself, but it can miss something, so look there too.",
    example: "For example: In August we are closed. Never talk about other shops. Also ask for the make of the bicycle.",
    words: "What should be different?", go: "Propose changes",
};
/** The agent as it would be after these calls. Or, with `before`, as it was when they were proposed. */
function after(agent, calls, before = false) {
    const draft = { ...agent.draft };
    for (const { function: name, arguments: given } of calls) {
        if (name === "blueprint.set_instructions")
            draft.instructions = (before ? given.replaces : given.text) ?? "";
        if (name === "blueprint.set_fields")
            draft.fields = ((before ? given.replaces : given.fields) ?? []);
        if (name === "blueprint.add_tool") {
            const { version, at_most, label, tool } = given;
            const use = before ? given.replaces : { name: tool, version: version, at_most: at_most ?? null, label: label ?? null };
            draft.tools = [...draft.tools.filter((each) => each.name !== tool), ...(use ? [use] : [])];
        }
    }
    return { ...agent, draft };
}
const list = (words, items) => items.length === 0 ? [] : [h("p", { textContent: words }), h("ul", {}, ...items.map((item) => h("li", { textContent: item })))];
export class Wizard {
    blueprint;
    parts;
    does;
    node;
    kept;
    title = h("h2", {});
    help = small("");
    says = h("div", { className: "says", role: "status" });
    questions = h("div", {});
    words = h("span", {});
    text = h("textarea", { rows: 5, maxLength: 10_000 });
    go;
    hand;
    why = small("First decide about the proposals in the form.");
    turn; // what the person can say next
    rest;
    alone = true; // whether there is nothing to see in the rest of the form yet
    asking = false; // whether a run is about to begin
    record = null; // of the run
    shown = false; // whether its proposal has been put into the form
    changes = []; // the parts of the form that it would change
    drawn = "";
    constructor(blueprint, open, parts, does) {
        this.blueprint = blueprint;
        this.parts = parts;
        this.does = does;
        this.kept = JSON.parse(sessionStorage.getItem(this.name) ?? "null") ?? { text: "", run: null, open: null };
        this.text.value = this.kept.text;
        this.text.oninput = () => this.keep({ text: this.text.value });
        this.go = button("", () => this.begin(), "main");
        this.hand = button("Fill in the form yourself", () => {
            this.alone = this.node.open = false;
            this.does.byHand();
        });
        this.turn = h("div", {}, this.questions, h("label", {}, this.words, this.text), h("div", { className: "buttons" }, this.go, this.hand), this.why);
        this.node = h("details", { className: "part", open: open || this.kept.run !== null }, h("summary", {}, this.title), this.help, this.says, this.turn);
        this.rest = resting(this.node);
    }
    get name() {
        return `wizard ${this.blueprint}`;
    }
    keep(more) {
        sessionStorage.setItem(this.name, JSON.stringify(Object.assign(this.kept, more)));
    }
    focus() {
        this.text.focus();
    }
    /** The run whose end is not known yet, if there is one. */
    get running() {
        return this.record === null || isLive(this.record) ? this.kept.run : null;
    }
    /** Whether a proposal is on its way. Until it is there, the form keeps still. */
    get busy() {
        return this.asking || this.running !== null;
    }
    async begin() {
        if (this.busy)
            return; // the second half of a double click
        this.asking = true;
        const before = (this.kept.before ?? []).map((question) => ({ question, answer: "" })); // not to be asked again
        const answers = [...before, ...(this.kept.asked ?? []).map(({ question, answer }) => ({ question, answer }))].slice(-MOST_ANSWERS);
        await this.does.attempt(this.node, async () => {
            try {
                const run = await this.does.begin(this.text.value, answers);
                [this.record, this.shown] = [null, false];
                this.keep({ run, open: null, last: "" });
            }
            finally {
                this.asking = false;
            }
        });
    }
    /** What the program says about the run that is `running`. Null: it does not know it any more. */
    hear(record) {
        if (record === null)
            this.keep({ run: null });
        this.record = record;
    }
    /** Put a proposal that has arrived into the form. */
    arrive(proposal, agent) {
        const { calls, added = [], removed = [], missing } = proposal;
        const [proposed, before, { open, asked }] = [after(agent, calls), after(agent, calls, true), this.kept];
        const news = [...list("This is new:", added), ...list("This is taken out:", removed)];
        for (const part of this.parts) {
            if (part.waiting)
                continue; // the person has begun to fill it in, such as where an email goes
            if (open === null || open.includes(part.title))
                part.propose(agent, proposed, before, part.title === ABOUT ? news : []);
        }
        this.changes = this.parts.filter((part) => part.proposed);
        if (open === null || asked === undefined) { // or else it was here already when the page was loaded again
            const read = (asked ?? []).map((each) => ({ ...each, sent: true }));
            this.keep({ asked: [...read, ...[...new Set(missing)].map((question) => ({ question, answer: "" }))] });
        }
        this.shown = true;
    }
    /**
     * The person has decided about all proposals. If they have used them, the form has now what the run read, and it leaves
     * the box. After a "no" it stays with its answers, because they may want to say it in other words.
     */
    settle(proposal, read) {
        const used = proposal.calls.length > 0 && this.changes.every((part) => part.taken);
        const { asked = [], before = [], run } = this.kept;
        const last = used && this.text.value.trim() === read ? read : "";
        if (last)
            this.text.value = "";
        this.keep({
            text: this.text.value, last, settled: run,
            asked: asked.filter((each) => !(used && each.sent)).map(({ question, answer }) => ({ question, answer })),
            before: [...before, ...asked.filter((each) => used && each.sent).map((each) => each.question)],
        });
    }
    /** Say how things stand, and what the person can do now. */
    update(agent, there) {
        const { record, parts, busy, kept } = this;
        const proposal = record?.state === "COMPLETED" ? record.result : null;
        if (proposal !== null && !this.shown)
            this.arrive(proposal, agent);
        const open = parts.filter((part) => part.proposed);
        const later = agent.draft.instructions !== "";
        this.alone &&= isBlank(agent) && !parts.some((part) => part.waiting);
        if (proposal !== null && open.length === 0 && kept.settled !== kept.run)
            this.settle(proposal, text(record.events[0].payload));
        const [ready, todo] = [open.filter((part) => !part.overtaken), this.shown ? parts.filter((part) => part.trouble) : []];
        const model = there.models.find((each) => each.name === there.defaults.model.name);
        const provider = model && !model.key_stored ? model.provider : null;
        const byHand = proposal?.by_hand ?? [];
        const trouble = record?.held ? `On hold: ${record.held}.` : record?.model?.no_answer ? standing(record) : "";
        const [asked, last] = busy ? [[], ""] : [(kept.asked ?? []).filter((each) => !each.sent), kept.last ?? ""];
        this.go.disabled = busy || provider !== null || open.length > 0;
        this.turn.inert = busy; // the model reads it now
        const titles = (some) => some.map((part) => `${part.title} ${part.trouble}`);
        const drawn = JSON.stringify([
            busy, this.running, record?.state, trouble, cost(record), provider, titles(open), titles(ready), titles(todo),
            later, this.alone, last, asked.map((each) => each.question),
        ]);
        if (drawn === this.drawn)
            return;
        if (this.drawn !== "")
            this.rest(); // a click was meant for what stood there before
        this.drawn = drawn;
        if (this.shown)
            this.keep({ open: open.map((part) => part.title) });
        const settle = (some, use) => some.forEach((part) => part.settle(use));
        const stop = button("Stop", () => this.does.attempt(this.says, () => this.does.stop(kept.run)));
        this.says.replaceChildren(...(provider ? [needsKey(provider)] : []), ...(busy ? [h("p", { textContent: trouble || "It is writing a proposal. That takes some seconds." })] : []), ...(this.running ? [h("div", { className: "buttons" }, stop)] : []), ...(record?.state === "FAILED" ? [
            h("p", { className: "trouble", textContent: `There is no proposal: ${record.result.reason}` }),
            h("p", { textContent: "You can try it again, or fill in the form yourself." }),
        ] : []), ...(record?.state === "CANCELLED" ? [h("p", { textContent: "It was stopped, and nothing has changed." })] : []), ...(proposal?.calls.length === 0 && byHand.length === 0 ? [h("p", { textContent: "It sees nothing to change in the form." })] : []), ...(open.length > 0 ? [h("p", {
                textContent: "The proposals stand in the form below, and nothing of them is stored until you use them. A model wrote "
                    + "them, so check what they say, and the numbers above all.",
            })] : []), ...(ready.length > 0 ? [h("div", { className: "buttons" }, button("Use all proposals", () => settle(ready, true)), button("Use none of them", () => settle(open, false)))] : []), ...list("Look at this in the form below:", todo.map((part) => `${part.title} ${part.trouble}`)), ...list("Change this yourself in the form below:", byHand), ...list("What the agent will not do:", proposal?.cannot ?? []), ...(record?.model ? [small(cost(record))] : []), ...(last ? [h("details", {}, h("summary", { textContent: "What you wrote last" }), h("p", { className: "text", textContent: last }))] : []));
        // What the person can say next. The inputs stay where they are, because somebody may be typing there.
        const { title, help, example, words, go } = later ? LATER : FIRST;
        [this.title.textContent, this.help.textContent, this.words.textContent, this.go.textContent] = [title, help, words, go];
        this.text.placeholder = example;
        [this.hand.hidden, this.why.hidden] = [!this.alone, open.length === 0];
        this.drawQuestions(asked);
    }
    drawQuestions(asked) {
        const above = "Visitors may ask this, and nothing says it yet. Answer what you like, and leave out the rest:";
        show(this.questions, asked.length === 0 ? [] : [null, ...asked], (each) => each?.question ?? "", (each) => {
            if (each === null)
                return h("p", { textContent: above });
            const answer = h("textarea", { rows: 1, maxLength: 2000, value: each.answer });
            answer.oninput = () => {
                const now = this.kept.asked.map((one) => (one.question === each.question ? { ...one, answer: answer.value } : one));
                this.keep({ asked: now });
            };
            return label(each.question, answer);
        });
    }
}
export const needsKey = (provider) => h("p", { className: "who" }, "To store a key, run this in the terminal: ", h("code", { textContent: `uv run arrokothi key ${provider}` }));
