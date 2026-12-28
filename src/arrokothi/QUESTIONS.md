# Questions about the rules, from the code

For the docs planner and the owner to decide. Until then the code follows the recommendation, unless a question says otherwise. Questions that were answered are now in the rules, and their numbers are not used again.

## 28. What `wizard.from_description` answers

The [catalog](../../docs/architecture/rules/catalog.md#recipes) lists the wizard as a recipe: the assistant "reads a description and proposes `blueprint.create`, `set_instructions`, `set_fields`, `add_tool` and `set_guardrails` calls". Rule 4 says that a recipe uses only public functions. The code needed more than that:

1. **A model has to read the description, and no public function lets one do that.** So the recipe is a function of its own. It begins an Execution with a program that comes with ArrokothI, for one draft and with a request key. The Execution's result has the proposed calls. All of them are public functions, and the wizard makes none of them itself.
2. **It proposes no `blueprint.create`.** A proposal names what it replaces (rule 11), so there has to be a draft first. The person names it, and then describes the agent.
3. **It leaves out what a model must not decide,** and leaves it to the person: where an email goes, whose yes a tool needs, a website, and every limit on money.
4. **It also says what it did not propose:** what the description asks for and the agent will not do, and which facts visitors will ask for that the description leaves out.

`set_guardrails` does not exist yet, so nothing proposes it.

**Recommendation:** accept all four, and change the row to: "A model reads a description of one draft's agent. Its result proposes `set_instructions`, `set_fields` and `add_tool` calls, later also `set_guardrails`, and says what the agent will not do and what the description leaves out. The person makes each call, changes it first, or leaves it." Rule 4 could add: "A recipe may also begin a program that comes with ArrokothI, as an Execution like any other."
