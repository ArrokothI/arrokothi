# The first application: an agent that applies for jobs

This page plans the first application built on ArrokothI. It serves [story S10](stories.md): an agent finds suitable jobs, adapts the applicant's resume to each one without inventing anything, and sends the application after the applicant's yes.

Written on 2027-01-01. Nothing on this page is built yet.

**Decided by the owner on 2027-01-01:**

- This is the first application. It begins with jobs and internships in software engineering and machine learning in the United States.
- Nothing is sent without the applicant's consent.
- The agent adapts the experience part to what the employer asks for, without bluffing.
- The model is Claude, used through the applicant's own Claude subscription.
- The result is compared with [Claude Duet](#the-comparison-with-claude-duet), and the record has to make that possible.

Everything else on this page is a proposal until it has been tried.

The application has a private repository of its own. The applicant's facts, resumes and applications never go into ArrokothI's public one. What turns out to be useful for other agents moves from the application into ArrokothI.

## One application from beginning to end

This is how it works once all the [steps](#steps) are built.

1. **Monday.** The applicant says what they look for. The agent searches, and comes back with ten jobs. For each one it says why it fits, and what speaks against it.
2. The applicant picks three. Each of them gets an Execution of its own.
3. For one of the three, the agent writes a resume and answers the questions of the form. It also says: "They ask for Kubernetes. Nothing in your facts mentions it."
4. **Tuesday.** The applicant changes one sentence and says yes to exactly this resume and these answers.
5. The application is sent once. The record shows what was sent, when, and what the employer's page answered.
6. **Two weeks later.** The same job appears on another page. The program shows that this application has already gone out.

## Two agents that know different things

A job posting is text written by strangers. A hidden sentence in it could tell the agent to send the applicant's address somewhere. So the agent that reads the web does not know the applicant's facts, and the agent that knows the facts cannot reach the web.

| | The search | The application for one job |
| --- | --- | --- |
| Starts | When the applicant asks for jobs | Once for each job that the applicant picks |
| Gets | What kind of job, where, from when, and what rules a job out. No name, no contact details, no resume | The approved facts, the present resume, and the saved text of the posting |
| Can use | Web search and reading pages | No web, no files and no commands. It can only hand in a draft, and ask the applicant |
| Ends with | A list of jobs, each with its address, its reasons and the text of its posting | One application that was sent, or that the applicant gave up |

Each posting's text is saved when it is found, because postings change and disappear.

## No bluffing

- **A list of facts comes first.** The applicant writes or confirms it once: each job, project, skill, number and date. Each fact has a name, such as F12. Only the applicant adds or changes a fact.
- **Each line of a resume names the facts it rests on.** The agent may choose facts, order them, and say them in the words of the posting.
- **A program checks what a program can check.** The named facts exist. Each number, date, employer, title and tool in the line stands in one of them. A line that fails is marked, and the applicant cannot approve the resume until it is corrected.
- **The applicant checks the rest.** No program can tell that "led the project" says too much when the fact says "helped with the project". So the page shows each changed line beside the old one and its facts.
- **A gap stays a gap.** If the employer asks for something that no fact covers, the agent names it and does not write it into the resume.
- **Some questions are never answered by the model:** the right to work, the need for a visa, salary, disability and everything else that is personal. The applicant answers them once, and the program uses exactly that answer or asks.

## What the record shows

The applicant wants to judge afterwards how well the agent worked. The Kernel records only what goes through it, so the application has to keep the rest.

| Question | Who keeps the answer |
| --- | --- |
| What was the agent told, and what did it answer? | The Kernel: accepted input and output |
| What exactly did the applicant approve, and when? | The Kernel: the exact request and the consent |
| What was sent, how often, and what came back? | The Kernel: action attempts and their evidence |
| What did the agent search for, which pages did it read, and what did it try? | The application. It saves every message of the run, as the Claude Agent SDK reports them |
| Which facts does each line rest on? | The application, together with the resume |
| What did the applicant correct? | The application. It compares the agent's draft with the approved version |
| How much of the subscription did it use? | The application, from the SDK's own report, which is an estimate |

The record says what happened. Whether a resume is good is the applicant's judgment, so the page asks for it: a short mark for each job found and for each draft.

## Steps

Each step begins after the applicant has judged the one before.

| Step | What the program does | Who presses submit | What is new |
| --- | --- | --- | --- |
| 0. Try Claude Duet | Nothing yet. The applicant writes the list of facts, and prepares five applications with Duet | The applicant, or Duet after their yes | Nothing to build |
| 1. Prepare | Finds jobs, writes the resume as a file, answers the form's questions | The applicant, on the employer's page. Then they tell the program | The connection to Claude, the facts, the checks, the page |
| 2. Fill in | After a yes, fills in the form and stops before the last button | The applicant | A program that fills in forms |
| 3. Send | After a yes, fills in the form and submits it | The program | One send, and what follows when nobody knows whether it arrived |

Step 2 needs a yes too. Uploading a file can already hand it to the employer, before anybody presses submit.

**How sending works in steps 2 and 3:**

- The model does not operate the employer's page. The applicant says yes to one exact request: the address of the form, each answer, and the exact file. A trusted program then enters precisely that.
- If the form asks something that the request does not answer, the program stops and sends nothing.
- If the page shows no confirmation after the last button, the result is [unknown](../architecture/12-the-service-may-have-published.md). The program does not press again. The applicant looks for the confirmation email, or asks the employer, and reports what they found.
- The agent may submit at most one application in each Execution. An application whose result is unknown counts.
- No program solves a test that is there to keep programs out. The applicant does that, or sends this application by hand.
- The program submits only where the site's terms allow it. LinkedIn [forbids it](https://www.linkedin.com/help/linkedin/answer/a1341387), so the agent never uses LinkedIn for more than a link that the applicant opens.

**Never twice for the same job.** The program makes the [request key](../architecture/rules/requests.md#kinds-of-key) of each Execution from the employer and the employer's own number for the job. A second start for the same job then leads to the Execution that exists already. Some pages do not show that number. Then the program lists the earlier applications to this employer, and the applicant decides.

## What has to be built

ArrokothI already has Executions, waiting, the exact yes, limits on how often, and one send with an honest "unknown". These parts are missing:

| Part | Where it goes first | Step |
| --- | --- | --- |
| A [Driver](../architecture/rules/drivers.md) for the Claude Agent SDK, with its answers to the [three questions about recovery](../architecture/rules/recovery.md#rules-for-a-drivers-recovery-contract) | The application | 1 |
| The facts, the check of each line, and the resume as a file | The application | 1 |
| A page to see jobs, compare drafts, correct and approve | The application | 1 |
| An action that names a file by its exact content ([artifact references](../architecture/rules/hosts.md#rules-for-artifact-references)) | ArrokothI | 2 |
| An adapter that fills in a form and reads the page's answer | The application | 2 and 3 |

This agent is written in code. The [factory](../architecture/18-building-a-blueprint.md) cannot build it, because it lacks these parts. Once the agent works, the test for the factory is to build it again from a description. Until step 1 has been judged, the factory gets repairs and no new features.

**About the Claude subscription:**

- Anthropic lets a person use the [Claude Agent SDK with their own plan](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan). The use counts against the plan's normal limits. Anthropic planned to change this in 2026 and has paused the change, so it may still come.
- [Nobody may offer a Claude login to other people](https://code.claude.com/docs/en/agent-sdk/overview) in a product without Anthropic's approval. Anyone else who runs the application uses an API key of their own.
- The model calls do not go through ArrokothI's gateway, so its [spending caps](../architecture/rules/requests.md#rules-for-spending-caps) do not apply. The Driver limits the number of turns instead.
- The use of the SDK is governed by Anthropic's Commercial Terms of Service. It is not open source, so it does not become part of ArrokothI's own package. Its terms are reviewed before the application depends on it.

## The comparison with Claude Duet

[Claude Duet](https://support.claude.com/en/articles/17631495-get-started-with-claude-duet) is an assistant that is ready to use. Its help pages say that it can take and create files, has a browser of its own, and is designed to ask before important actions. They do not say whether it can upload a resume into an employer's form. Step 0 finds that out.

**How to compare fairly:**

1. The applicant writes the list of facts first. Both get the same facts, the same resume and the same rule: nothing that the facts do not cover.
2. In step 0, Duet prepares applications for five jobs. The applicant keeps the text of each posting and Duet's first draft, and writes down the numbers below. They may send these applications.
3. Once step 1 works, the agent writes drafts for the same five saved postings. These drafts are only compared and never sent, because the employer would get a second application.
4. For finding jobs, both get the same wishes on the same day.

| What to count | How |
| --- | --- |
| Statements that the facts do not cover | Read each line against the facts. This number matters most |
| Corrections | Lines that the applicant changed before they would send it |
| The applicant's time | Minutes for each application |
| Jobs that fit | Of ten jobs found, how many the applicant would apply for, and how many were closed already |
| Anything sent or uploaded without a yes | Each case |
| What is known two weeks later | Can the applicant say what they sent to whom, with which resume, and whether it arrived? |
| Use of the subscription | As far as each of them shows it |

Five jobs show clear differences, not small ones. Invitations to interviews are too few to compare.

**What the result means.** If Duet invents nothing, sends nothing without a yes, and can still say two weeks later what went out, then the applicant uses Duet and steps 2 and 3 are not built. That would also count against assumptions [4 and 5](assumptions.md#the-assumptions). If Duet fails at one of these, that failure is what the application has to do better.

## Still open

- **Which employers' forms come first.** Some systems, such as Greenhouse, [show their postings to any program](https://docs.greenhouse.io/job-board.html), but accept an application from a program only with a key that the employer holds. So the program has to use the form that applicants see. The terms of each system are read before step 2.
- **How long the record is kept,** and how the applicant deletes it.
- **How far the subscription reaches.** Step 1 measures what one search and one application use.
