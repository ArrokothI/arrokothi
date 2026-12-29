# Questions about the rules, from the code

For the docs planner and the owner to decide. Until then the code follows the recommendation, unless a question says otherwise. Questions that were answered are now in the rules, and their numbers are not used again.

## 31. A wizard that changes the settings itself

The wizard proposed, and the person used each proposal or not. In the owner's second trial (2026-12-29) that was no help. They asked for another greeting and named the address of an email. The wizard understood both, and could only write: change this yourself in the form below. The owner: "it should update for me, not I'm still need to type by myself, during the multi-round conversation." They want a conversation: they say what the agent should do, the model asks, they answer, the model changes the settings and says whether that is good enough or asks again, for at most five or ten rounds.

What the code does now:

1. **A round can change every part of a draft that is about the agent's work:** its name, its instructions sentence by sentence, the greeting, the questions to click with their prepared answers, the details, and the tools. It can also take each of them out. The model, the limits on money, the websites and publishing are not in its form.
2. **The page makes the calls at once.** The program of the wizard still makes none itself (rule 4). The page shows what is new and what is gone, part by part, with one button that takes the whole round back. Each call names what it replaces, also when it is taken back, so nobody else's change is lost (rule 11). While a round runs, the form keeps still.
3. **The wizard can say where an email goes, and only in the person's own words.** The program looks for the address in what the person wrote. If it does not stand there letter by letter, the tool does not come in, and the person is asked for it once.
4. **The wizard can say who gives the yes and how often a tool is used, if the person says so.** It cannot say that nobody has to give a yes.
5. **It asks at most 3 questions in a round and 10 in all.** What a draft still needs comes first: where a tool sends something, a greeting, the details. Then come five topics that nearly every visitor asks about (what it offers, prices, times, the place, what happens next), each at most once and only if the draft does not answer it, and then questions about just this business. When none is left, the page says that the agent is good enough to begin with.
6. **The program itself checks two things that a small model forgets.** If a round changes a number in one place, or puts a new one beside it, and the old one still stands in another, such as a prepared answer, the person is asked about it. And if nothing came of an answer, the page says so.

Making the calls at once does no harm outside: they change only a draft. Visitors get nothing of it before a person has published it, and whoever publishes sees the settings and the card.

**Recommendation:** accept all six. These sentences would change:

- [Recipes](../../docs/architecture/rules/catalog.md#recipes): "The UI shows the calls it is about to make before it makes the ones that change anything." It could go on: "If they change only a draft, the UI can make them first. Then it shows what has changed, and can take it back in one step."
- [Rule 4](../../docs/architecture/rules/catalog.md#rules) stays: the program of a recipe makes no call itself. But its result "lists calls for a person to make". That could say: "for whoever began it to make".
- The row of `wizard.from_description`: "The model does not propose where an email goes, whose yes a tool needs, a website or a limit on money. The person decides those. The person makes each proposed call, changes it first, or leaves it." It could say: "Where something goes, the model can only take from the person's own words. It cannot propose that a tool needs nobody's yes, and it proposes no model, website or limit on money. The UI makes the calls and can take them back." The list of calls would get `rename`, `set_opening` and `remove_tool`.
- [Rule 13](../../docs/architecture/rules/catalog.md#rules): the result still says what the person asked for and does not get. It no longer lists what they have to change in the form themselves.
- The [roadmap](../../docs/plan/roadmap.md): "A wizard that proposes and decides nothing", "Nothing changes until the builder accepts it", "Where an email goes, whose yes a tool needs, the website and the limits on money stay with the builder", and "It does not change or remove a field or a tool, or change how the chat begins."

An assistant of another make that builds over MCP is not touched by this. It makes calls to a draft already, and cannot publish.

The next question gets number 32.
