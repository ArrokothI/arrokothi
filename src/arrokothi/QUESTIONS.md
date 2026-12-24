# Questions about the rules, from the code

For the docs planner and the owner to decide. Until then the code follows the recommendation. Questions that were answered are now in the rules, and their numbers are not used again.

## 3. How is a question to a person answered?

Needed for workflows.

Version 1 promises human input requests, and `blueprint.add_step` uses them, but the catalog has no function to list or answer one. `approval.decide` is for actions only.

Recommendation: build human input requests together with the workflow steps that use them, and add the function then.
