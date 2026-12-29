/**
 * Building an agent: a conversation with the wizard, the form of its draft, its card, and the websites that show it. A
 * chat that tries it stays beside them.
 *
 * The form stores itself, part by part. The card is what the program made of it. A publish names the card that is on
 * the screen, so nobody publishes anything else than what they looked at.
 */
import { type Answer, type Body, Refusal, act, ask, attempt as tryTo, insist, notice, refreshing, why } from "./ask.js";
import { type Call, there as standsThere } from "./changes.js";
import { type Blueprint, Part, type Workspace, choice, isBlank, label, lines, name, partsOf, questionsOf, same } from "./form.js";
import { $, button, h, resting, show, small, time } from "./parts.js";
import { Talk, cost, drawEntry, isLive, sends, sure } from "./talk.js";
import { type Made, Wizard, needsKey, prepare } from "./wizard.js";
import { type Action, type Entry, standing } from "./words.js";

type Listed = Answer<"blueprint.list">["blueprints"][number];
type Card = Answer<"blueprint.card">;
type Checked = Answer<"blueprint.validate">;
type Website = Answer<"deploy.list">["websites"][number];
type Terms = Omit<Body<"deploy.embed">, "request_key" | "blueprint" | "version" | "key">;
const VIEWS = ["build", "settings", "publish"] as const; // what the screen shows of an agent, one at a time
type View = (typeof VIEWS)[number];

const EXAMPLE = "http://localhost:8002"; // the made-up website of `arrokothi website example`
const PARTS: Record<string, string> = { // what the program calls them, and what a person calls them
  instructions: "what it is for", opening: "how the chat begins", fields: "what it finds out", tools: "its tools",
  model: "the model", spending_cap_usd: "the spending cap", program: "what ArrokothI tells every agent",
};

/** One agent that was opened in this tab. It stays as it is while another one is on the screen. */
type Form = {
  agent: Blueprint; // as the program last showed it
  card: Card;
  checked: Checked;
  name: Part;
  parts: Part[];
  wizard: Wizard;
  websites: Website[];
  touched: number; // counts what this page did to the websites,
  seen: number; // and how much of that `websites` shows already
  offer: HTMLDetailsElement; // the form for one more website
};

/** What a preview began with, and goes on with. This tab remembers it, because no list shows a preview. */
type Trial = { id: string; hash: string; greeting: string; visitors: string[] }; // the tools that need the visitor's yes

export type Builder = { look: () => Promise<void>; listen: () => void; quiet: () => void };

/** Where an agent stands, in a few words. */
const state = ({ published, hash }: Pick<Listed, "published" | "hash">): string =>
  published === null ? "Not published yet" : `Version ${published.number}${published.hash === hash ? "" : ", changed since"}`;

export function builder(): Builder {
  const forms = new Map<string, Form>();
  let open: string | null = null; // the agent on the screen. Null is a new one, which does not exist yet
  let there: Workspace | null = null; // what there is to choose from
  let trial: Trial | null = null;
  let begins: string | null = null; // an agent whose first words wait until it is on the screen
  let stores = 0; // counts what was stored. An answer that was asked for before that is old
  let storing: Promise<void> = Promise.resolve();

  const here = (): Form | undefined => (open === null ? undefined : forms.get(open));
  const refresh = refreshing(load);
  const attempt = (place: HTMLElement, doing: () => Promise<unknown>): Promise<void> => tryTo(place, doing, refresh);

  async function load(): Promise<void> {
    const [which, before, tried] = [open, stores, talk.id];
    const [{ blueprints }, workspace] = await Promise.all([ask("blueprint.list", { archived: true }), ask("workspace.inspect", {})]);
    there = workspace;
    drawList(blueprints);
    fresh.update(null, there);
    if (which === null || which !== open) return;
    if (!blueprints.some((each) => each.blueprint === which)) return choose(null); // from another database
    const known = forms.get(which);
    const [touched, run] = [known?.touched ?? 0, known?.wizard.running ?? null];
    const [agent, card, checked, record, round, sites] = await Promise.all([
      ask("blueprint.open", { blueprint: which }),
      ask("blueprint.card", { blueprint: which }),
      ask("blueprint.validate", { blueprint: which }),
      tried === null ? null : ask("execution.inspect", { execution_id: tried }).catch(gone),
      run === null ? null : ask("execution.inspect", { execution_id: run }).catch(gone),
      known?.seen === touched ? null : ask("deploy.list", {}),
    ]);
    if (which !== open || before !== stores || card.hash !== agent.hash || checked.hash !== agent.hash) return void refresh();
    const form = known ?? built(agent, card, checked, workspace);
    Object.assign(form, { agent, card, checked });
    if (sites) {
      form.websites = sites.websites.filter((each) => each.blueprint === which && each.ended_at === null);
      form.seen = touched;
    }
    if (tried === talk.id) {
      talk.record = record;
      if (tried !== null && record === null) begin();
    }
    if (run !== null && run === form.wizard.running) form.wizard.hear(round);
    draw(form);
    if (known === undefined && form.wizard.running !== null) void refresh(); // it began before this page was loaded again
  }

  /** A preview that this database does not know, such as one from before somebody emptied it. */
  function gone(error: unknown): null {
    if (error instanceof Refusal) return null;
    throw error;
  }

  function built(agent: Blueprint, card: Card, checked: Checked, workspace: Workspace): Form {
    const changed = (part: Part): void => store(form, part);
    const { blueprint } = agent;
    const form: Form = {
      agent, card, checked, websites: [], touched: 0, seen: 0, name: new Part(name, agent, changed),
      parts: partsOf(workspace, agent, changed),
      wizard: new Wizard(blueprint, {
        begin: async (text, answers) => {
          await stored(form); // what was just typed is part of what the round changes
          if (form === here()) draw(form); // from now on it keeps still
          return (await act("wizard.from_description", { blueprint, text, answers })).execution_id;
        },
        stop: (run) => act("execution.cancel", { execution_id: run }), make: (calls) => make(form, calls), attempt, turn,
      }),
      offer: h("details", { open: true }, h("summary", {}), terms(null, "Make the line for its pages", (chosen) => (
        embed(form, { version: form.agent.published!.number, ...chosen })
      ))),
    };
    forms.set(agent.blueprint, form);
    return form;
  }

  function draw(form: Form): void {
    const { agent, wizard, parts } = form;
    [form.name, ...parts].forEach((part) => part.update(agent));
    wizard.update(agent, there!);
    $("draft").hidden = $("turns").hidden = false;
    if ($("build").children[0] !== wizard.node) { // it has just been opened
      $("build").replaceChildren(wizard.node);
      $("called").replaceChildren(form.name.node);
      $("parts").replaceChildren(...parts.map((part) => part.node));
      const before = sessionStorage.getItem(`view ${agent.blueprint}`) as View | null;
      turn(before ?? (wizard.begun || isBlank(agent) ? "build" : "settings"));
    }
    $("settings").inert = wizard.busy; // or else somebody types where something will change
    $("agent-name").textContent = agent.name;
    $("agent-state").textContent = state(agent);
    $("try-it").hidden = isBlank(agent);
    $("try-later").hidden = !isBlank(agent);
    drawCard(form);
    drawWebsites(form);
    drawShelf(form);
    talk.draw();
    if (begins !== agent.blueprint) return;
    begins = null;
    void wizard.send();
  }

  /** Show the conversation with the wizard, the form, or what comes after them. */
  function turn(view: View): void {
    for (const each of VIEWS) {
      $(each).hidden = each !== view;
      $(`to-${each}`).setAttribute("aria-pressed", String(each === view));
    }
    if (open !== null) sessionStorage.setItem(`view ${open}`, view);
    if (view === "build") (here()?.wizard ?? fresh).shown();
  }

  /** Make these calls one after the other, after everything that is on its way already. */
  async function make(form: Form, calls: Call[]): Promise<Made[]> {
    const made: Made[] = [];
    storing = storing.then(async () => {
      stores++;
      for (const call of calls) {
        try {
          form.agent = await (insist(call.function, call.arguments as never) as Promise<Blueprint>);
          made.push({ left: standsThere(form.agent, call) });
        } catch (error) {
          made.push({ refused: why(error) });
        }
      }
      stores++;
    });
    await storing;
    void refresh();
    return made;
  }

  /** Store one part of a form, after everything that is on its way already. */
  function store(form: Form, part: Part): void {
    const save = part.save(form.agent);
    drawCard(form); // from now on nobody can publish, until this is stored
    if (save === null) return;
    storing = storing.then(async () => {
      stores++;
      form.agent = (await save()) ?? form.agent;
      stores++;
      void refresh();
    });
  }

  /** Wait until everything is stored that was just typed. If the program then has something else than the form, this
   * refuses to go on. */
  async function stored(form: Form): Promise<void> {
    for (let last: unknown = null; last !== storing; await storing) last = storing;
    for (const part of [form.name, ...form.parts]) {
      if (part.waiting) throw new Refusal(`this is not stored yet: ${part.title}`);
      if (!part.hasSeen(form.agent)) throw new Refusal(`somebody has changed this. Look at it again: ${part.title}`);
    }
  }

  // ----------------------------------------------------------------------- which agent

  function drawList(all: Listed[]): void {
    $("new-agent").setAttribute("aria-current", String(open === null));
    const names = (place: HTMLElement, some: Listed[]): void => show(
      place, some,
      (each) => JSON.stringify([each.blueprint, each.name, state(each), each.blueprint === open]),
      (each) => {
        const item = button("", () => choose(each.blueprint));
        item.setAttribute("aria-current", String(each.blueprint === open));
        item.append(h("b", { textContent: each.name }), h("span", { textContent: state(each) }));
        return item;
      },
    );
    const archived = all.filter((each) => each.archived_at !== null);
    names($("agent-list"), all.filter((each) => each.archived_at === null));
    names($("archived-list"), archived);
    $("archived").hidden = archived.length === 0;
    $("archived-count").textContent = `Archived (${archived.length})`;
  }

  /** Show one agent, or the page for a new one. */
  function choose(id: string | null): void {
    if (id !== null && id === open) return;
    open = id;
    sessionStorage.setItem("agent", id ?? "");
    trial = JSON.parse(sessionStorage.getItem(`try ${id}`) ?? "null") as Trial | null;
    $("draft").hidden = $("try-later").hidden = id !== null; // until they are drawn
    $("turns").hidden = $("try-it").hidden = true;
    $("agent-name").textContent = id === null ? "A new agent" : "";
    $("agent-state").textContent = "";
    for (const place of ["build", "called", "parts", "card", "sites", "offer"]) $(place).replaceChildren();
    const form = here();
    if (form) form.touched++; // what stands there cost something since
    notice("");
    talk.go(trial?.id ?? null);
    if (form) draw(form);
    if (id !== null) return;
    $("build").append(fresh.node);
    fresh.update(null, there);
    turn("build");
    fresh.focus();
  }

  /** The conversation about an agent that does not exist yet. With its first words, or without the wizard, it begins to. */
  const fresh = new Wizard(null, {
    begin: async (text) => {
      const { blueprint } = await act("blueprint.create", {});
      prepare(blueprint, text);
      begins = blueprint;
      choose(blueprint);
      return null;
    },
    byHand: () => attempt($("build"), async () => {
      const { blueprint } = await act("blueprint.create", {});
      sessionStorage.setItem(`view ${blueprint}`, "settings" satisfies View);
      choose(blueprint);
    }),
    stop: async () => undefined, make: async () => [], attempt, turn,
  });

  const shelf = resting($("shelf"));

  /** The way out of the list, and back. The program says no while a website shows the agent. */
  function drawShelf({ agent: { archived_at: since } }: Form): void {
    const words = since === null ? "Archive it" : "Bring it back";
    if ($("archive").textContent === words) return;
    $("archive").textContent = words;
    $("archive-words").textContent = since === null
      ? "Then it leaves the list. Nothing is deleted, and you can bring it back."
      : "It is archived: it is not in the list, and no website can show it.";
    shelf(); // a second click was meant for what the button said before
  }

  // -------------------------------------------------------------------------- the card

  const rest = resting($("card"));

  function drawCard(form: Form): void {
    if (form !== here()) return;
    const { agent, card, checked, websites } = form;
    // As long as the form does not show what the program has, nobody can publish that.
    const pending = [form.name, ...form.parts].flatMap((part) => (
      part.waiting ? [`Not stored yet: ${part.title}`]
        : part.hasSeen(agent) ? [] : [`Somebody has changed this, and you see it when you leave the field: ${part.title}`]
    ));
    const provider = there?.models.find((each) => each.name === agent.draft.model.name && !each.key_stored)?.provider;
    const shown = websites.map(({ key, version, sites }) => ({ key, version, sites }));
    const all = JSON.stringify([agent.blueprint, agent.published, card, checked, pending, provider, shown]);
    if (($("card").children[0] as HTMLElement | undefined)?.dataset["key"] === all) return;
    show($("card"), [all], (key) => key, () => {
      const place = h("div", {});
      const list = (words: string, items: string[], className = ""): HTMLElement[] =>
        items.length === 0 ? [] : [h("div", { className }, h("p", { textContent: words }), h("ul", {}, ...items.map((item) => h("li", { textContent: item }))))];
      const since = card.compared_with !== null && agent.published?.hash !== card.hash;
      place.append(
        h("h2", { textContent: "What it can do at most" }),
        small("Nobody wrote this. The program made it from the settings, and holds the agent to it."),
        ...(card.can.length > 0 ? list("It can:", card.can) : [h("p", { textContent: "It can only talk." })]),
        ...list("It cannot:", card.cannot), ...list("It spends:", card.spends),
        ...(since ? list(`New since version ${card.compared_with}:`, card.new, "news") : []),
        ...(since ? list(`No longer, since version ${card.compared_with}:`, card.gone, "news") : []),
        ...(since && card.changed.length > 0
          ? [small(`Changed since version ${card.compared_with}: ${card.changed.map((part) => PARTS[part] ?? part).join(", ")}.`)] : []),
        ...list("This stops it from running:", checked.problems, "trouble"), ...list("Good to know:", checked.warnings, "warning"),
        ...(provider ? [needsKey(provider)] : []),
        ...publishing(form, place, pending),
      );
      return place;
    });
    rest(); // a click was meant for the card that stood here before
  }

  function publishing(form: Form, place: HTMLElement, pending: string[]): HTMLElement[] {
    const { agent: { blueprint, published }, card, checked, websites } = form;
    if (published?.hash === card.hash && pending.length === 0) {
      return [h("p", { className: "done", textContent: `This is version ${published.number}, published ${time(published.published_at)}.` })];
    }
    const number = (published?.number ?? 0) + 1;
    const boxes = websites.map((site) => ({ site, box: h("input", { type: "checkbox", checked: true }) }));
    const press = button(`Publish as version ${number}`, () => attempt(place, async () => {
      const made = await insist("blueprint.publish", { blueprint, hash: card.hash });
      for (const { site, box } of boxes) {
        if (box.checked) await embed(form, { key: site.key, version: made.number });
      }
    }), "main");
    press.disabled = checked.problems.length > 0 || pending.length > 0;
    return [
      ...boxes.map(({ site, box }) => h("label", { className: "tick" }, box, `Show it on ${site.sites.join(", ")} too, instead of version ${site.version}`)),
      ...(boxes.length > 0 ? [small("New visitors get the new version. Open conversations finish with the old one.")] : []),
      ...pending.map(small),
      h("div", { className: "buttons" }, press),
    ];
  }

  // ----------------------------------------------------------------------- the websites

  /** Do something to a website, and look at all of them again, whatever came of it. */
  const touch = (form: Form, doing: Promise<unknown>): Promise<unknown> => doing.finally(() => form.touched++);

  /** Make the line for a website. Or, with the `key` of one, change what is named here, and nothing else. */
  function embed(form: Form, chosen: Terms & { key?: string; version?: number }): Promise<unknown> {
    return touch(form, act("deploy.embed", { blueprint: form.agent.blueprint, ...chosen }));
  }

  function drawWebsites(form: Form): void {
    const { agent: { published, archived_at: archived }, websites } = form;
    $("offer").hidden = published === null || archived !== null;
    $("later").hidden = !$("offer").hidden;
    $("later").textContent = archived === null
      ? "When you have published it, you can put it on a website here."
      : "An archived agent cannot be on a website. Bring it back first.";
    if ($("offer").children[0] !== form.offer) $("offer").replaceChildren(form.offer);
    const words = websites.length === 0 ? "Put it on a website" : "Put it on one more website";
    const summary = form.offer.children[0]!;
    if (summary.textContent !== words) {
      summary.textContent = words;
      form.offer.open = websites.length === 0;
    }
    show($("sites"), websites, (site) => JSON.stringify([site, published?.number]), (site) => drawWebsite(form, site));
  }

  function drawWebsite(form: Form, site: Website): HTMLElement {
    const place = h("article", {});
    const last = form.agent.published?.number ?? 0;
    const version = choice(Array.from({ length: last }, (_, i) => [String(last - i), `version ${last - i}`]), String(site.version));
    version.onchange = async () => {
      await attempt(place, () => embed(form, { key: site.key, version: Number(version.value) }));
      version.value = String(site.version); // if it worked, this is no longer on the page
    };
    const line = h("input", { type: "text", readOnly: true, value: site.snippet });
    const copy = button("Copy the line", async () => {
      line.select();
      copy.textContent = await navigator.clipboard.writeText(site.snippet).then(() => "Copied", () => "Please copy it yourself");
    });
    const stop = button("", () => undefined);
    sure(stop, "Stop it for good", "Really stop it?", () =>
      attempt(place, () => touch(form, insist("deploy.end", { key: site.key }))));
    place.append(
      h("h3", { textContent: site.sites.join(", ") }),
      label("New visitors get", version),
      h("p", { textContent: `Conversations so far: ${site.conversations}. Today they cost $${site.today_usd} of $${site.a_day_usd}.` }),
      small(site.covers), ...site.warnings.map((words) => h("p", { className: "warning", textContent: words })),
      label("The line for the website's pages, at the end of each one", line),
      h("details", {}, h("summary", { textContent: "Change it" }), terms(site, "Store", (chosen) => embed(form, { key: site.key, ...chosen }))),
      h("div", { className: "buttons" }, copy, stop),
      small("When you stop it, the chat is gone from these pages at once, also for whoever is writing."),
    );
    return place;
  }

  /** What a website may do. Without `site`, it is a new one. Of one that is there, `done` gets only what the person
   * changed. The rest may have changed since this page asked for it. */
  function terms(site: Website | null, words: string, done: (chosen: Terms) => Promise<unknown>): HTMLElement {
    const defaults = there!.defaults;
    const sites = h("textarea", { rows: 2, required: true, placeholder: "https://www.example.com", value: site?.sites.join("\n") ?? "" });
    const message = h("input", { type: "text", required: true, maxLength: 500, placeholder: "Please call us: 555-0100", value: site?.message ?? "" });
    const number = (value: number): HTMLInputElement => h("input", { type: "number", min: "1", step: "1", required: true, value: String(value) });
    const dollars = (value: string, more = {}): HTMLInputElement => h("input", { type: "text", inputMode: "decimal", value, ...more });
    const patience = number(site?.patience_seconds ?? defaults.patience_seconds);
    const hour = number(site?.an_hour ?? defaults.an_hour);
    const day = dollars(site?.a_day_usd ?? defaults.a_day_usd, { required: true });
    const stop = dollars(site?.hard_stop_usd ?? "", site ? { required: true } : { placeholder: "twice as much" });
    const place = h(
      "form", { className: "terms" },
      label("The websites that may show it, one address on each line", sites),
      label("What a visitor reads when the chat cannot go on, such as a number to call", message),
      h(
        "details", {}, h("summary", { textContent: "Limits" }),
        label("New conversations in an hour, at most", hour), label("After so many dollars a day, no new ones begin", day),
        label("After so many dollars a day, the open ones stop too", stop),
        label("So many seconds without an answer, and the visitor reads the text above", patience),
      ),
      h("button", { textContent: words }),
      ...(site ? [] : [h(
        "p", { className: "who" }, "To see it on this computer first, take the address ", h("code", { textContent: EXAMPLE }),
        " and run this in the terminal: ", h("code", { textContent: "uv run arrokothi website example" }),
      )]),
    );
    const read = (): Terms => ({
      sites: lines(sites.value), message: message.value, an_hour: Number(hour.value), a_day_usd: day.value.trim(),
      hard_stop_usd: stop.value.trim() || null, patience_seconds: Number(patience.value),
    });
    const before = read();
    place.onsubmit = (event) => {
      event.preventDefault();
      const chosen = read();
      for (const name of Object.keys(chosen) as (keyof Terms)[]) if (site && same(chosen[name], before[name])) delete chosen[name];
      void attempt(place, async () => {
        await done(chosen);
        if (site === null) sites.value = "";
      });
    };
    return place;
  }

  // ------------------------------------------------------------------------- trying it

  const talk: Talk = new Talk(
    { log: $("try-log"), text: $("try-text"), send: $("try-send") },
    {
      begin: async (words) => {
        const form = here()!;
        await stored(form); // what was just typed belongs to it
        const { blueprint, hash, draft } = form.agent;
        const { execution_id: id } = await act("test.chat", { blueprint, hash, text: words });
        const visitors = draft.tools.filter((each) => each.approver === "visitor").map((each) => each.name);
        const made: Trial = { id, hash, greeting: draft.opening.greeting, visitors };
        sessionStorage.setItem(`try ${blueprint}`, JSON.stringify(made));
        if (open === blueprint) trial = made;
        return id;
      },
      entry: (entry) => drawEntry(entry, "You, as a visitor", asks),
      first: (): Entry[] => {
        const greeting = trial?.greeting ?? here()?.agent.draft.opening.greeting;
        return greeting ? [{ who: "greeting", position: 0, text: greeting }] : [];
      },
      around: drawAround,
      refresh,
    },
  );

  function drawAround(): void {
    const { id, record, unconfirmed } = talk;
    const form = here();
    const fresh = id === null && !unconfirmed;
    const first = fresh ? "Write what a visitor would write." : "";
    $("try-standing").textContent = record === null ? first : record.held ? `On hold: ${record.held}.` : standing(record);
    $("try-cost").textContent = cost(record);
    $("try-again").hidden = id === null;
    $("try-stale").hidden = id === null || form === undefined || trial?.hash === form.agent.hash;
    $("try-form").hidden = record !== null && (!isLive(record) || Boolean(record.held));
    const questions = fresh ? questionsOf(form?.agent.draft.opening.questions ?? []).map((each) => each.question) : [];
    show($("try-questions"), questions, (each) => each, (each) => button(each, () => talk.send(each)));
  }

  /** In a preview, whoever runs it says yes or no, whoever is asked in a real conversation. */
  function asks(action: Action): HTMLElement {
    const place = h("div", {});
    const visitor = trial?.visitors.includes(action.operation);
    const who = visitor ? "In a real conversation, the visitor is asked in the chat." : "In a real conversation, this waits in the inbox.";
    const decide = (approve: boolean): Promise<void> =>
      attempt(place, () => act("approval.decide", { action_id: action.id, request_hash: action.request_hash, approve }));
    place.append(
      small(`${who} For now you decide, and nothing goes out.`),
      h("div", { className: "buttons" }, button("Yes, exactly this", () => decide(true)), button("No", () => decide(false))),
    );
    return place;
  }

  /** An empty chat, with the draft as it is now. */
  function begin(): void {
    sessionStorage.setItem(`try ${open}`, "null");
    trial = null;
    notice("");
    talk.go(null);
  }

  // ----------------------------------------------------------------------------- start

  $("new-agent").onclick = () => choose(null);
  for (const each of VIEWS) $(`to-${each}`).onclick = () => turn(each);
  $("try-again").onclick = begin;
  $("archive").onclick = () => {
    const { blueprint, archived_at: since } = here()!.agent;
    void attempt($("shelf"), () => insist("blueprint.archive", { blueprint, archived: since === null }));
  };
  sends($("try-form"), $("try-text"), () => talk.send());
  window.onbeforeunload = (event) => {
    if ([...forms.values()].some((form) => [form.name, ...form.parts].some((part) => !part.isStored(form.agent)))) event.preventDefault();
  };

  let first = true;
  return {
    /** Ask for everything again. The first time, open the agent that was open before this page was loaded again. */
    look: async () => {
      const before = first ? sessionStorage.getItem("agent") : null;
      first = false;
      if (before || !$("build").children.length) choose(before || null);
      else await refresh();
    },
    listen: () => talk.listen(),
    quiet: () => talk.quiet(),
  };
}
