# Questions about the rules, from the code

For the docs planner and the owner to decide. Until then the code follows the recommendation, unless a question says otherwise. Questions that were answered are now in the rules, and their numbers are not used again.

## 32. A note that only the business sees

In the owner's third trial (2027-01-01), an agent takes applications for a job. It shows the applicant a summary, and after their yes it sends an email. The owner wanted one more line in that email, for the business only: a score from 1 to 10, and a star for "read this one yourself". The applicant saw both.

By the rules, that was right. Whoever says yes sees exactly what is sent ([binding exact consent](../../docs/architecture/rules/authority.md#binding-exact-consent)). But it means that nobody can build what the owner described, and the wizard did not say so. It put the score into the email and dropped the words "only the business".

The wish is not special to jobs. A business may also want to know how urgent a request is, or whether it fits what they offer, and not say that to the visitor.

| Way | For and against |
| --- | --- |
| A line in the email that the visitor does not see | No. The visitor would say yes to something else than what is sent. |
| The business says yes instead of the visitor | It works today. But the visitor cannot check their own details before they go out. |
| A second email that needs nobody's yes | A draft has each tool only once, so it does not work today. And the model that writes it also talks with the visitor, so it can give the score away. |
| A detail that the agent judges by itself | It is new, but small. |

**Recommendation:** the last one.

1. The builder adds a detail, says that the agent judges it, and writes what counts, such as "10: has built something alone that people use". Nobody asks the visitor for it.
2. The model call that fills in the other details fills in this one too. That call does not talk with the visitor. The model that does never hears of this detail, so it cannot give it away.
3. It is saved with the other details, which a visitor does not see today either. The business reads it on its own page, in the inbox and beside the conversation. It is not in the email.
4. It comes with a reason that names what the visitor said, so that a person can check it. A reason alone does not make a score better. In a trial on 2027-01-01, the small model gave one sentence about a project 8 or 9 of 10, and a whole conversation about it no more. Once it was told what each score means, it gave 4 and 10. So the builder has to write that.
5. The chat tells the visitor that the business gets an automatic assessment of the conversation. The builder cannot turn that sentence off.

Judging people who apply for a job has laws of its own in some places, such as the European Union. A business has to check that itself. The page where a builder adds such a detail should say so.

These sentences would change:

- The row of [`blueprint.set_fields`](../../docs/architecture/rules/catalog.md#factory-building-blueprints-level-3): a detail can also be one that the agent judges.
- [When somebody follows up](../../docs/architecture/rules/runtime-patterns.md#when-somebody-follows-up): "a page on which visitors talk to an agent tells them that the business can read the conversation". It could go on: "and, if the agent judges something by itself, that it does so."

Until this is decided, the wizard should at least say that it cannot be done: the visitor sees the whole email, also a score. [Rule 13](../../docs/architecture/rules/catalog.md#rules) asks for that already.

## 33. An operation that saves something in the application's own table

Every operation [acts outside, reads outside or stays inside](../../docs/architecture/rules/effects.md#what-an-operation-touches). The small application in [tests/notebook](../../tests/notebook/app.py) has an operation that fits none of them: after a person's yes, it writes a note into the application's own table. It sends nothing out, so it does not act at an outside service. But it also does more than "calculates, or reads what the deployment itself holds".

The kind matters in a preview. What stays inside is really carried out there, and everything else is simulated. So with "stays inside", somebody who tries out a draft would change the real notes.

**Recommendation:** an operation that changes something lasting counts as one that acts outside, also when that is the application's own table or file. Then a preview simulates it, and the factory asks for a yes by default. "Stays inside" remains for calculating and reading. The first row of the table could say: "It changes something that lasts: at an outside service, or in what the application itself keeps".

The code does this already without a change: the notebook's operation names no kind, and then it counts as one that acts outside.

The next question gets number 34.
