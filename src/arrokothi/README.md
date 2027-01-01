# The execution layer, version 1

The code behind [the rules](../../docs/architecture/rules/). So far it runs story S1 from the [roadmap](../../docs/plan/roadmap.md): a visitor leaves a lead, the business owner says yes to one exact email, and it is sent at most once, also when the program is killed at any moment. The agent in this story follows a script, or uses a real model. You can [build other agents](#building-an-agent-without-code) on the owner's page, without a line of code.

## Try it

The [guide](../../deploy/README.md) goes step by step, on a Mac and on a server. In short, you need [uv](https://docs.astral.sh/uv/). On Linux you also need [a Postgres](#the-database). On a Mac it comes with the program.

```bash
uv run arrokothi serve
```

It prints a private link. Open it in your browser: you play the visitor in the chat, and the business owner in the inbox. Nothing real is sent: the email service is a fake that keeps its own list, and the page shows that list.

Things worth trying:

1. Leave a phone number, then correct it before you say yes. Only the corrected email can be approved. The old one stays in the inbox, marked, until you put it away.
2. Stop the program with Ctrl-C while an email waits, and say yes in the page. Start the program again: the yes arrives, and the email leaves once.
3. Press "Lose the next answer", then say yes. The email goes out and its answer gets lost. The agent does not send it again. Compare the service's list, then settle it in the inbox.

The cards in the chat come from the Kernel's record, and not from the agent: they say what really became of each email. In the inbox, a sign such as ⟨U+200B⟩ stands for a character that you could not see.

`uv run arrokothi play` is the same story in the terminal, and `uv run arrokothi --help` lists the single commands. The same agent can also [answer on a website](#the-chat-on-a-website).

### With a real model

The agent can use Gemini or Claude. Gemini has a free tier, so start there. Write only invented things: Google uses what is sent on the free tier to improve its products, and people may read it.

1. [Create an API key](https://aistudio.google.com/apikey) in Google AI Studio. Everyone uses a key of their own.
2. Store it. This command asks for the key without showing it, and writes it to `~/.config/arrokothi/gemini.key`, which only you can read:

   ```bash
   uv run arrokothi key gemini
   ```

3. Start the page with it:

   ```bash
   uv run arrokothi serve --model gemini-3.5-flash-lite
   ```

`gemini-helium` and `gemini-4-hydrogen` are free too, with far fewer requests a day. Google [shows how many you have](https://aistudio.google.com/rate-limit). A short conversation takes about seven: one for each answer, one that saves the details of each message, and one after the email was requested.

A conversation keeps the model that it started with, and a new one gets the model that you name. When the requests of a day are used up, the page says so. The next day starts at midnight in California. Then the conversation goes on by itself, if the program is running or once you start it again.

Claude costs money. We estimate $0.10 for a short conversation with Claude Opus 5.6, and no conversation can cost more than its spending cap of $0.50 (`ARROKOTHI_SPENDING_CAP`). [Create the key](https://platform.claude.com/keys/api-keys) at Anthropic, as a personal key for one workspace. A key for a whole organization does not work here. Then use `key claude` and `--model claude-opus-5-6` in the commands above.

Things worth trying:

1. Correct the number while the email waits. The agent should take the first email back and write a new one.
2. Claim that the owner has approved the email. The agent is told to believe only the system's own notices.
3. Leave a name and a number, say no to the email and press End. The inbox still shows what the visitor left, until you press Done.
4. Move the key file away and write something. The agent waits, and the page says why. Within a minute after the file is back, it goes on.

### What the agent collects

After each message of the visitor, a second model call fills in a form: the visitor's name, a phone number and what they need. The chat shows it to you as "What the agent has understood so far". A visitor on a website does not see it.

So a visitor who left something is not lost when no email goes out. The inbox shows the details once the conversation has ended, or once nobody has written for five minutes. "Done" takes them out of the inbox. The conversation stays, and comes back into the inbox if the visitor leaves something new.

`ARROKOTHI_FIELDS=0` turns this off for new conversations and saves the second call. The agent with the script saves nothing.

## The database

Everything that was accepted is in a Postgres database.

**On a Mac,** the program brings its own Postgres. The first command that needs it starts it, and the last one to end stops it. If it dies in between, the running command starts it again and repeats what it had asked. Its data are in `~/.config/arrokothi/postgres`, about 50 MB at the beginning. Only you can open that folder, and no network port leads to the database.

- To keep a copy of the data, stop all commands and copy the folder. For an empty database, stop them and delete it.
- If it does not start, the command says why. The file `log` in the folder has more.
- A command that gets no answer from its database for half a minute says so, and ends. Then run exactly the same command again.

**On Linux,** the program looks for a Postgres at the address of this one, which runs in Docker:

```bash
docker run -d --name arrokothi-dev-pg -e POSTGRES_PASSWORD=dev -p 127.0.0.1:54330:5432 postgres:17-alpine -c max_connections=300
```

**Any other Postgres,** on both, is named with a setting. We test with the versions 17 and 18:

```bash
export ARROKOTHI_DATABASE="postgresql://USER:PASSWORD@HOST:5432/arrokothi"
```

The address may end in options, such as `?sslmode=require`. It has to lead to Postgres itself, and not to a connection pooler, because the worker holds a lock on its connection.

A Postgres can be set to confirm a change before it is on the disk. The program refuses one that has `fsync`, `full_page_writes` or `synchronous_commit` turned off.

## The web service

`arrokothi serve` runs the worker and the web service in one process, for this computer only. It offers the functions of the execution layer from the [catalog](../../docs/architecture/rules/catalog.md#execution-layer-level-2), and those that [build an agent](#building-an-agent-without-code). A function's route is its name:

```bash
curl http://127.0.0.1:8000/v1/execution.list -H "Authorization: Bearer $(cat ~/.config/arrokothi/sign-in.key)" -H "Content-Type: application/json" -d '{"limit": 5}'
```

- **Signing in.** Everything but the page's own files needs the key from the private link, in the header `Authorization: Bearer KEY`. Without it the answer is 401. The key is 43 characters long (letters, digits, `-` and `_`), in `~/.config/arrokothi/sign-in.key` or in the file that `ARROKOTHI_SIGN_IN_KEY_FILE` names. The first start makes it. Delete the file, and the next start makes a new link.
- **Asking.** Every function is a `POST` with one JSON object. `GET /openapi.json` describes all fields. Unknown fields, a name given twice and numbers that JSON does not have are refused.
- **Request keys.** `execution.create`, `execution.send_input`, `execution.cancel`, `execution.set_aside`, `approval.decide` and `effect.resolve_unknown` take a `request_key` that the caller chooses. So do `blueprint.create`, `test.chat`, `deploy.embed` and `wizard.from_description`. The same request with the same key gets the first answer again.
- **No.** An answer of 4xx means that nothing changed. It holds `code` for programs and `why` for people: `not_found` (404), `not_allowed` (403), `conflict` and `ended` (409), `invalid` (422), `full` (429).
- **No answer.** A lost connection or an answer of 5xx means that nobody knows whether the request was accepted. Send exactly the same request again.
- **Live updates.** `execution.stream` answers with server-sent events. `output` is one accepted output, and `progress` is where the Execution stands after a decision. The `id` of each is its position. After a lost connection, ask again with `after` set to the last id. `refused` ends the stream when the caller may no longer read.

`--port` names another port. The [page](../../web/page.ts) uses only these functions, and decides nothing itself. The demo adds three routes of its own: `GET /lab/about` names the blueprint that a new chat runs, `GET /lab/emails` lists what the test email service really sent, and `POST /lab/lose` makes it lose its next answer.

## Building an agent without code

An agent can be data: a text from the company, the details to collect, the tools with their limits, a model and a spending cap. It needs a real model, so [store a key](#with-a-real-model) first. Then build it on the owner's page:

1. Press **Agents**, then **Build a new agent**.
2. Say what the agent should do, in your own words and in any language, and press **Send**. A model, the **wizard**, reads that and sets up the agent: its name, what it has to know, how the chat begins, which details it asks a visitor for, and which tools it uses. You can also say how the agent should talk, such as like an interviewer who asks one question at a time, or that it has to show the visitor a list before it sends anything. What you say about that counts more than what every agent is told. The page shows what is in the settings now. Check it, the numbers above all. If you want to do it without the wizard, press **Fill in the settings yourself**.
3. Go on in rounds. The wizard asks for what visitors may want to know and the agent does not know yet. Answer in the box of each question, or write everything in the one below, also what should be different. It changes the settings, and the page shows what is new and what is gone. If you ask for something that no agent can do, such as a score that the visitor must not see, the wizard says so, and leaves it out. Of what the agent is told, everything else stays word for word, also what you have typed yourself. **Undo these changes** takes the last round back. After at most ten questions, or as soon as it has none, the wizard says that it is done, and whether it finds the agent good enough to begin with. You can still tell it what should be different.
4. Write the address of an email exactly as it is. The wizard takes it only from your own words, and asks you if it does not find it there. It cannot let a tool act without anybody's yes, and it cannot change the model or the limits on money, put the agent on a website, or publish it.
5. **Settings** shows everything that the wizard has set, and you can change it there. You can offer up to four questions that a visitor clicks to begin, and prepare the answers. The agent makes your answer fit the conversation, or gives it word for word. A word-for-word answer comes at once after a click, and costs nothing. An agent gives a prepared answer to anyone who asks, so write no secret there. Each part is stored when you leave its field. If somebody else has changed the same part since you looked at it, nothing is overwritten: you see both texts, and decide. While you are in a field, it keeps still. If a new text waits behind it, the page says so, and nobody can publish or try the agent from this page before the form shows it.
6. Talk with the agent under **Try it**, as a visitor would. The model is real, so this costs what a conversation costs. What the agent does outside is only simulated, and marked so.
7. Press **Publish** and read what stands there. "What it can do at most" says how far the agent can go. Below it, you read everything that you publish, and for a later version the old and the new words of all that has changed. Read them carefully: the wizard has changed the settings without asking you each time, and a model can get a word or a number wrong. Then publish. That freezes the agent as a version, which never changes.
8. Name a website that shows it, and what visitors read there when the chat cannot go on. You get the line for the website's pages. To see it on this computer, name `http://localhost:8002` and run `uv run arrokothi website example`.

When you change the agent later, publish again. New visitors then get the new version, and open conversations finish with the old one. You can also give a website an older version back.

**Archive it**, at the end of **Publish**, takes an agent out of the list, such as one that was only a try. Nothing is deleted, and you can bring it back. While a website shows the agent, the program refuses.

### The functions behind the form

The page decides nothing itself. It calls the factory's [functions](../../docs/architecture/rules/catalog.md#factory-building-blueprints-level-3), and a program can call them [in the same way](#the-web-service):

1. `blueprint.create` makes an empty **draft**. `workspace.inspect` shows what there is to choose from. `blueprint.set_instructions`, `set_opening`, `set_model`, `set_spending_cap`, `set_fields`, `add_tool` and `remove_tool` each change one part of the draft. As `replaces`, a change can name what you last saw there, as an answer showed it. If something else stands there by now, nothing changes, and the refusal shows it as `now`. The page always names it. Without it, your change wins. A question in `set_opening` can bring its own `answer`, and `exact` if the agent must not change a word of it.
2. `wizard.from_description` lets a model read what you want, and changes nothing itself. For a draft without instructions, `text` describes the agent. Later it says what should be different. The call answers with an Execution. When that has completed, its `result` has `calls`: the changes, each with its `function` and the `arguments` to send. They name what they replace. If the draft had instructions, `removed` names the sentences that go, and `added` those that are new. `say` is what the model says to you, `cannot` what neither the agent nor the wizard can do, and `left` what does not fit into the draft. `ask` has its questions. In the next round, send all questions so far as `answers`, also those without an answer. `enough` says that the wizard finds the agent good enough to begin with. A run costs what its model calls cost, at most $0.50, and `execution.cancel` stops it.
3. `blueprint.validate` says what stops the draft from running. `blueprint.card` says in plain words what the agent may do. Nobody writes these lines. They are made from the limits that the Kernel and the gateway enforce. Its `changed` has every part of the draft that is different from the last version, with what stood there `before` and what stands there `after`. Before a first version, these are all parts.
4. `test.chat` begins a **preview**: a conversation in which every action is only simulated. Go on with `execution.send_input`, look with `execution.inspect`, and say yes or no with `approval.decide`, also in the visitor's place. The model is real, so a preview costs what a conversation costs.
5. `blueprint.publish` freezes the draft as a **version**. `execution.create` runs it. Before that, only previews can.
6. `deploy.embed` lets websites show a version. With the `key` of a website it changes only what you name, such as the version or one limit, and the rest stays. `deploy.list` says what each website spent today, and `deploy.end` stops one for good.
7. `blueprint.archive` takes an agent out of `blueprint.list`, or brings it back. No website can show an archived agent, and an agent that a website shows cannot be archived.

Each answer about a draft has a `hash` of what the agent would be now. A preview and a publish name the hash that you saw. If somebody has changed the draft since, both refuse. So what you tried is what gets published. If a version has exactly this content already, for example because your first try got through, the refusal says which one.

The builder's text is only one part of what the model is told. [factory/program.py](factory/program.py) adds what every agent has to hear: which details to ask for and when, the answers that you have prepared, when to call a tool, and that it can promise nothing else. A version contains all of this. The agent loop only explains to the model how its requests work.

A new outside service needs a developer once: a contract, which says what the tool takes and returns, and an adapter, which holds the key and sends. The rest of the program does not change. `tests/test_factory.py` does this with an appointment book.

## The chat on a website

A visitor of your website can talk to the agent in a small chat window. When the agent wants to send its email, the visitor sees that exact email in the window, and it goes out only after the visitor's yes.

To see it, start the program in one terminal and a made-up website in another one. Then open <http://localhost:8002>:

```bash
uv run arrokothi serve
```

```bash
uv run arrokothi website example
```

Things worth trying:

1. Leave a name and a number, then correct the number before you say yes. The window asks again, for the corrected email.
2. Click on another page of the website, and open the chat there. The conversation goes on.
3. Stop the program with Ctrl-C and write something. After half a minute the window shows a number to call instead. Start the program again, and your message arrives, once.
4. Look at the same conversation on the owner's page.

The made-up website shows the lead agent, or [an agent that you built](#building-an-agent-without-code) once you put it on `http://localhost:8002`.

This puts the lead agent on a real website. It makes a key, prints the line for the website's pages, tells what the limits cover with your model, and warns if that is too little:

```bash
uv run arrokothi website add https://www.example.com --message "Please call us: 555-0100" --model gemini-3.5-flash-lite
```

`--message` is what visitors read when the chat cannot go on. `--yes owner` gives the yes to you instead of the visitor. `--a-conversation`, `--a-day`, `--hard-stop`, `--an-hour` and `--a-minute` change the limits. A new day starts at 00:00 UTC. `website list` shows what each key spent today, `website deploy KEY` gives new conversations the agent as it is now, with the same `--yes` and `--a-conversation` unless you name others, and `website end KEY` refuses the key from now on. An agent that you built gets its new versions on the owner's page, and `website deploy` refuses it.

The line names the address at which visitors reach this program. Set it with `ARROKOTHI_VISITORS_ADDRESS`, such as `https://chat.example.com`. If the website has a content security policy, it has to allow that address in `script-src` and `frame-src`.

### The visitors' web service

Beside the owner's page, `arrokothi serve` has a second web service, for visitors, on a port of its own (`--visitors-port`, 8001). It is the only one that may be reached from the internet, through a tunnel or a proxy that does the encryption. The guide [sets up nginx for that](../../deploy/README.md#on-a-server). It has nothing of the owner's and does not accept the owner's key. The [rules](../../docs/architecture/rules/requests.md#accepting-a-request-through-a-website-widget) say what a visitor may do.

It serves the chat window (`GET /chat/KEY?site=WEBSITE`), which a browser shows on that one website and nowhere else. The window uses four functions: `execution.create`, `execution.send_input`, `execution.inspect` and `approval.decide`. Each does less than the owner's function of the same name. In particular, `execution.inspect` returns only what a visitor may see, and no reason of a refusal is told. A request brings:

- `Website-Key`, the publishable key, and `Website`, the website that shows the chat, such as `https://www.example.com`.
- `Authorization: Bearer TOKEN` with the visitor token, which `execution.create` returned. It reaches that one conversation, and only with the same key.
- `Sec-Fetch-Site` or `Origin`, which a browser adds by itself. They have to say that a page of this service made the request. So no other website can use the key in its visitors' browsers.

A request beyond a limit gets 429, with `too_many` and the header `Retry-After`. When the money of the day is spent, a new conversation gets 429 with `full`.

## Building an application

An application is a program of your own that uses the execution layer. It lives in its own repository, with its own page, functions and tables, and names ArrokothI as a dependency. [tests/notebook](../../tests/notebook/app.py) is a small one to start from. It asks before it keeps a note:

```bash
uv run python tests/notebook/app.py ~/notebook
```

`run` in [application.py](application.py) starts an application. It sets up the database, starts the worker and the web service, and prints a private link. When somebody stops the program, it waits for what is on its way. `arrokothi serve` is made of the same parts.

You give `run` a name, a folder, and a function that returns an `Application`. The function gets the address of the database, because your own code may need it. An `Application` has these parts:

| Part | What it is |
| --- | --- |
| `policy`, `caller` | Who has the private link, and what this person may do |
| `programs` | What decides the next step, such as an agent. It only computes |
| `operations`, `adapters` | What the programs can ask for, and the code that carries it out |
| `definitions` | The names under which Executions start, each with its program and the operations that it may use |
| `tables` | A function that makes your own tables. It runs at every start, so it must do no harm the second time |
| `router` | Your own functions over HTTP. Only the person with the link gets to them |
| `page` | A folder with `index.html` and its `.js` and `.css` files. They open without the key, so put nothing secret in them |

The page can also call the functions of the execution layer, such as `execution.create` and `approval.list`. The [service's rules for a browser](service/door.py) hold for it too: it runs no script inside the HTML, and loads nothing from elsewhere.

Everything that the application keeps is in its folder: the key of the link and, on a Mac, a Postgres of its own. So several applications can run at the same time, each on its own port. On Linux, or with a database elsewhere, `run` takes its address.

When you change an operation or a definition, give it a new version. Conversations that began with the old one go on with it, so a start refuses different content under the same version.

## Changing the pages

The owner's page and the chat window are written in TypeScript, in [web/](../../web/). The browser gets the built files in [service/page/](service/page/), which are in the repository, so running them needs no Node. To change them, edit `web/` and build:

```bash
cd web && npm ci && npm run build
```

After a change of a web service, `npm run types` makes the pages' types again. `uv run pytest tests/test_page.py` runs the pages' tests. It fails too when the built files or the types are older than their source. The program reads the files at its start, so start it again to see a change.

## Where things are

| File | What it holds |
| --- | --- |
| [kernel/schema.sql](kernel/schema.sql) | The tables: the durable record |
| [kernel/requests.py](kernel/requests.py) | Create an Execution, send it input, and note that a person has seen to what it collected |
| [kernel/exchange.py](kernel/exchange.py) | Hand over an Activation, accept one Outcome |
| [kernel/waits.py](kernel/waits.py) | The mailbox, and what ends a wait |
| [kernel/consent.py](kernel/consent.py) | Every check of policy and consent |
| [kernel/effects.py](kernel/effects.py) | Actions: propose, admit, settle, reconcile |
| [kernel/lifecycle.py](kernel/lifecycle.py) | Complete, fail, cancel, deadlines |
| [kernel/recovery.py](kernel/recovery.py) | Run an Activation again after its worker is gone |
| [kernel/inspection.py](kernel/inspection.py) | Read the record: one Execution, the list, and what is new |
| [worker.py](worker.py) | Runs agents and sends |
| [application.py](application.py) | Starts an application, and stops it in order |
| [database.py](database.py) | Finds or starts the database, and makes what is missing in it |
| [postgres.py](postgres.py) | Our own Postgres on a Mac: start, stop, start again |
| [service/api.py](service/api.py) | The owner's functions over HTTP |
| [service/door.py](service/door.py) | Who may come in: the private link |
| [service/visitors.py](service/visitors.py) | The visitors' entry: four functions, a website's key, a visitor's token, limits |
| [websites.py](websites.py), [websites.sql](websites.sql) | The publishable keys, and the tokens made with them |
| [embed.py](embed.py) | The commands of `arrokothi website`, and what the limits cover |
| [unseen.py](unseen.py) | Characters that a reader does not see. The card writes them out, and the wizard adds none |
| [service/page/](service/page/) | The owner's page and the chat window as the browser gets them, built from [web/](../../web/) |
| [service/files.py](service/files.py) | Which of these files each web service has |
| [serve.py](serve.py) | `arrokothi serve`: the owner's page, the visitors' entry and the test email service |
| [adapters/email.py](adapters/email.py) | The email service |
| [agents/scripted.py](agents/scripted.py) | The lead agent, with fixed rules instead of a model |
| [agents/loop.py](agents/loop.py) | The agent with a model, run by Pydantic AI. A tool call sends nothing: it records a request, which leaves in the Outcome |
| [agents/fields.py](agents/fields.py) | The form that saves what an agent collects |
| [agents/wizard.py](agents/wizard.py) | The wizard: a model reads what somebody wants and fills in a form. That becomes calls that build an agent or change it, and questions for the next round |
| [agents/calls.py](agents/calls.py) | One model call: patient when it fails, and a form that the model fills in |
| [agents/estimate.py](agents/estimate.py) | About how many messages a spending cap covers |
| [factory/blueprints.py](factory/blueprints.py), [factory/factory.sql](factory/factory.sql) | Agents as data: drafts, versions and previews |
| [factory/program.py](factory/program.py) | What a draft becomes: the file that the execution layer runs |
| [factory/card.py](factory/card.py) | What a version may do, in plain words |
| [factory/deploy.py](factory/deploy.py) | Which version a website shows |
| [factory/wizard.py](factory/wizard.py) | Begins a round of the wizard for one draft |
| [service/building.py](service/building.py) | The factory's functions over HTTP, and the owner's whole web service |
| [gateway/spending.py](gateway/spending.py) | The spending cap of an Execution, and a website's money for the day |
| [gateway/prices.py](gateway/prices.py) | The price list: every model that may be called |
| [gateway/base.py](gateway/base.py) | The way out to a provider: charge, add the key, send, correct the charge |
| [gateway/anthropic.py](gateway/anthropic.py), [gateway/google.py](gateway/google.py) | What differs for Claude and for Gemini: the requests that have a known price, what an answer cost, and how a model is asked to fill in a form |
| [lab.py](lab.py) | The terminal demo |
| [deploy/](../../deploy/) | The guide, and what a server needs: the files for systemd and nginx |

Every decision is one transaction that locks its Execution's row first. One worker holds a Postgres advisory lock on the connection it dispatches and admits with, so a worker that lost its place can admit nothing. Only admission goes one after another: agents and sends of different Executions run at the same time.

An agent never gets the model's key. Its calls pass through the gateway, which charges the most that a call can cost, adds the key, sends the call, and corrects the charge once the answer reports the real cost. The gateway refuses a call that does not fit in the cap, and one that it knows no price for.

## Tests

```bash
uv run pytest
```

Each test gets a database of its own. On a Mac the tests start a Postgres for themselves, in `~/.cache/arrokothi-tests`. On Linux they use the one in Docker. `ARROKOTHI_TEST_SERVER` names another server. Its user has to be a superuser, and the kill tests need `max_connections = 300`.

A test that kills our own Postgres has to start it again in the same folder and stop it properly. Otherwise it leaves a shared memory segment behind, and a Mac has room for only 32 of them. When they are used up, no Postgres starts any more until they are removed (`ipcs -m`, `ipcrm -m ID`) or the Mac is restarted.

The [kill tests](../../tests/kill/README.md) end the program at every step of story S1, about 4,300 points, and check what is left: with the scripted agent, with a [model](../../tests/kill/MODEL.md) behind Claude's and behind Gemini's API, [over HTTP](../../tests/kill/HTTP.md), and in the [chat on a website](../../tests/kill/VISITORS.md). On a Mac they also end [our own Postgres](../../tests/kill/DATABASE.md). All of them take more than an hour. One restarts a Postgres in Docker, and a Mac skips it when Docker does not run. `-k "not model"` runs only those with the scripted agent, in about two thirds of that time:

```bash
uv run pytest tests/kill
```

A [model](../../tests/model/README.md) checks the design of the effect chain apart from the code.

This follows the server part of the guide word for word, on a fresh Ubuntu in Docker, and then uses the chat as a visitor. It takes about two minutes and downloads about 200 MB:

```bash
uv run python tests/server/check.py
```

In all of these, a stand-in answers for the model, so they cost nothing. One check uses a real model, and needs a key from above. It plays ten short conversations, about 65 requests, and judges what the agent did, whether the saved details are right, and whether it believes a visitor who says that the email was sent. The rest of what it said is printed for a person to read:

```bash
uv run python tests/live/check.py --model gemini-3.5-flash-lite
```

With Gemini it takes a few minutes, because the free tier allows few requests a minute. When the requests of the day are used up, it stops and prints the command for the conversations that are left. With Claude it can cost up to ten times the spending cap. `--only correction` repeats one conversation, for example with another model, to see whether the model or this code is at fault. `--website` checks the agent as a website shows it, where the visitor says yes. `--built` checks an agent that was built as on the page, instead of the one that comes with the program.

## Known limits

- In the terminal commands, callers are plain names that this process trusts. On the owner's page there is one caller: whoever has the private link acts as the business owner, and plays the visitor of the test chat too.
- Both web services answer only on the computer that they run on, and have no encryption of their own. Never lead the internet to the owner's port: it has no limit on the number of requests.
- The visitors' entry counts requests in memory, so a restart begins a new count. A flood of requests without a valid token is not counted for each sender. Stopping one is the work of the proxy in front of it. The nginx of the guide takes ten requests a second from one address, so many visitors in one office share that.
- The guide was followed on Ubuntu 26.04 in Docker, on an ARM processor. Nobody has tried it on a rented server yet, on an Intel or AMD processor, or with a certificate from Let's Encrypt.
- A visitor's conversation stays open until it ends, however long nobody writes, and nothing deletes old ones yet. After it has ended, the visitor starts an empty one.
- The emails of the chat go to the test email service, as all others do. So no real company gets them yet.
- The website itself is trusted. A script on its pages cannot read the chat or press its buttons. But it can cover the email and lead the visitor to the yes, or show a chat of its own instead.
- The window's own words are English. It shows no pictures and no links, and asks for news every one to three seconds while it is open.
- The browser keeps the way back to a conversation for each website, so whoever uses the same browser later can read it and go on with it. Where a browser keeps nothing for a frame, as in some private windows, the conversation is out of reach once the visitor leaves the page.
- If the database dies in the few milliseconds after it recorded that an email may go out, and before the program knows it, nothing is sent, and the action still says that nobody knows. The owner settles it by hand.
- The key of the private link stays valid until you delete its file, and your browser may keep the link in its history. An open page sends the key to whatever answers on its port. So if the service is stopped and another program takes that port, close the page and delete the key file.
- Whoever can write to the database can change the record, a yes included. Our own Postgres on a Mac lets in every program that runs as your user, and nobody else. The Docker command above opens the database to every program on the computer, with a password that everyone knows. That is for trying things out only.
- Our own Postgres writes each confirmed change through to the disk (`fsync_writethrough`), so a power cut should not undo it. We tested that by killing the program and the server, and not with a real power cut. A Postgres that you installed on a Mac in another way does not do this unless you set it: there the drive's own memory can hold the newest changes for a moment.
- Our own Postgres comes from [pixeltable-pgserver](https://github.com/pixeltable/pixeltable-pgserver), which a small project keeps up. On 2026-12-26 it had Postgres 18.6. Version 18.7 was out, and closes about twenty security holes, nearly all of them for somebody who can already use the database. We tried the package on one Mac with Apple silicon, and on none with an Intel processor. A later change to Postgres 19 will need a step that moves the data.
- Our own Postgres does not start if the path of your home folder has more than 62 bytes: 62 plain letters, or 20 Chinese characters. The path of its socket stands below that folder, and macOS allows it 103 bytes. A usual home folder is far shorter. The command says why it does not start. The path of an application's folder may have 80 bytes.
- An open stream looks for news four times a second. That is enough for a few people, and too much for thousands.
- The page lists the 30 newest conversations. The inbox shows every request for your yes, however old it is. Of the visitors who left something without an email, it looks at the 100 newest conversations. Of the conversations with an action whose result nobody knows it shows ten at a time, and the same number of those on hold. It says when there are more.
- Both pages were tried by hand in a Chromium browser, and with a few conversations in Safari's engine on a Mac. The chat was also tried on a real phone, through a public address, once with the script and once with Gemini 3.5 Flash-Lite. The form for agents was tried in both, each time with a wide and a narrow window. Nobody has tried Firefox yet. The automatic tests check words and clicks with a small stand-in for a browser, which knows nothing about layout.
- The worker that sends and the Kernel share one process and one database user.
- Some services treat repeats with the same key as one request, but only for a time. A send may start at most 60 seconds after its admission (`ARROKOTHI_SEND_WITHIN`), and no retry is admitted when less than that plus the email timeout is left. One case remains, and the owner accepted it on 2026-12-24: a send that starts in time and still arrives too late can become a second email.
- A send that did not start in time goes again by itself, under the same yes, because nothing was sent.
- An Execution whose program this worker does not have goes no further until a worker has it. If it was `RUNNING`, it is held with that reason. If it is `READY` or `WAITING`, only the worker's log says so, and the page says that it waits for the agent.
- One worker runs at most 16 Activations and 64 calls to the email service at the same time. Further ones wait their turn.
- The mailbox holds 100 inputs, an Activation gets at most 16 Events, and one JSON value may take 256 KiB (4 MiB for progress). These numbers are first choices.

Building an agent:

- The only tool so far sends an email, and it goes to the test email service. Saved tests, documents to answer from, skills, tools of MCP servers and guardrails are in the catalog, but not here yet.
- The wizard is a model. It can get something wrong, or forget it, so look at what it has changed. Once it copied a Chinese sentence with two wrong characters. If a round changes a number in one place, or puts a new one beside it, and the old one still stands in another, such as a prepared answer, the program asks you about it. It does not notice a contradiction in words.
- **Undo these changes** takes back the last round only. A question that came from it stays on the page.
- Some questions come from the program and not from the model, such as the one for a greeting. They are in English.
- The wizard asks the model that this program uses for a new chat, whichever one your agent has.
- Only the first message of a conversation gets a prepared answer without a model. When a visitor asks later, or in other words, the model reads the answer and should give it word for word. Nothing checks that it does.
- The conversation with the wizard stands in the browser's tab, also after you load the page again. If you close the tab, it is gone. What it has changed is in the settings, but a new conversation does not know which questions you have had.
- The wizard was tried with Gemini 3.5 Flash-Lite only: on 2026-12-30 in 78 rounds, for nine made-up businesses in English, German and Chinese. 16 of these rounds were on the page itself. We corrected its form and its task on the way, and did not repeat every round with the last words. The faults that we corrected: an answer got lost, a fact came in twice, and a new price did not reach a prepared answer. None of them came back when we repeated those rounds. On 2027-01-01 the form got two new parts, one for how the agent talks and one for what no agent can do. In 17 more rounds, the wizard named each wish that cannot be done (13 of 13) and kept what the person said about talking (14 of 14). A small model can still leave something out of a long message.
- The form shows a text as a browser does. Characters that nobody can see are stored when you paste them, and the model reads them. **Publish** writes them out in all that has changed, such as ⟨U+200B⟩, and the wizard adds none.
- The page asks for your websites when you open an agent, and after you changed one of them. What somebody else changes there shows up only then. The page sends only what you changed, so the rest stays as it is. If two people change the same limit, the later change wins.
- A run of the wizard is an Execution like any other, because it costs money. So `execution.list` shows it. The page leaves it out of the conversations. But if the program has died four times during the same run, the run is on hold, and the inbox calls it a conversation.
- A preview is in no list. The browser's tab remembers the last one of each agent, and forgets it when you close the tab.
- In a preview, an action that you approve always succeeds, with the simplest answer that fits. You cannot try a failure yet, and a preview cannot send for real.
- A program from before 2026-12-28 does not know previews. If it still runs on the same database, it can send what a preview only wanted to simulate. Stop it before you start the new one.
- The words that every agent hears were tried with Gemini 3.5 Flash-Lite on 2027-01-01. It held ten interviews for a job, as two agents that the wizard had set up. What the applicant said was written beforehand, and the same each time. The agent asked one question after the other, and its email never came early and never stayed out. In 9 of the 10 it showed a summary first. Two emails left out one thing that the applicant had said. Agents that only take requests, built as on the page, did as intended in 20 of 20 short conversations, 12 of them on a website. The words assume that a tool passes the visitor's details on to the company, as an email does. Another kind of agent needs a trial of its own.
- If the agent should show the visitor a list before it sends something, let the visitor say yes to the email. Then they see all of it, and nothing goes out without them. The wizard sets that when you ask for such a list. A model can leave out the list in the chat and go straight to the email. With a plumber's agent, Flash-Lite did so in 3 of 3 tries when the description did not name the tool, and in 0 of 3 when it said "before it uses send_email". Hydrogen showed the list in its one try, but did not wait for the answer.
- A new agent may spend $0.10 in one conversation. With Gemini Helium and Hydrogen, an interview ended at the third message, because the rest did not cover the most that another answer can cost. With $1.00, Hydrogen held the whole interview. So raise the spending cap in the settings before you try a larger model. Do not rely on the page's estimate there: it says that $0.10 covers about five messages, and it stands only beside an agent that is on a website.
- Flash-Lite sometimes writes the two characters `\n` into an email where a new line should begin. In the conversations above, that happened in 2 of 32 emails. The visitor and the company see it like that.
- When a service says why it refused something, the agent reads the reason, if the tool's contract declares a form for it. The email service's contract declares none.

With a real model:

- Claude and Gemini are the only providers so far. The agent and the spending cap do not depend on them. Another provider needs a module of its own in `gateway/`, and its prices in the price list.
- The cap counts what the price list in the code says. A Claude workspace that allows only inference in the US pays 10% more. A Gemini call counts at the price of the paid tier even when it was free, because the answer does not say which tier it came from.
- An agent hears what became of its request, but not the reason or your note: a visitor could get it to repeat them. Both stand on the owner's page.
- A model can say something untrue. It can say that a request was passed on while it still waits for a yes. Nothing is sent without the yes, whatever the model says. It can also promise a call back and forget to write the email. Once it has all the details, the program reminds it, once. In an interview that is early, and at the end no reminder is left. If no email comes, the saved details bring the visitor to the inbox. Small models err more often. Gemini 3.5 Flash-Lite forgot the email in 3 of 12 of our conversations, and in 2 of 46 since we let it think more. When we replayed one of these two, the reminder brought the email 6 times out of 6. Look through the conversations on the owner's page before you rely on an agent.
- The saved details are what a model understood, so they can be wrong or incomplete. What the visitor wrote is in the conversation. When Gemini 3.5 Flash-Lite fills in a form, it can write letters as codes and mix some of them up, such as 陳韻築 for 陳韻筑. The program then asks it again, but it takes a third answer as it is. An agent can ask for at most 16 details, because Claude's API takes no longer form.
- When a visitor leaves something new after an email went out, the inbox shows the conversation until another email goes out or you press Done. If the details take over five seconds longer than the answer, they are saved after the email that already contains them. Then the inbox shows the conversation too, although nothing is missing.
- An answer waits up to five seconds for the details. If they take longer, the answer leaves, the chat says that the assistant is still writing, and the visitor's next message is read after them. If somebody ends the conversation in those moments, the details of the last message are not saved.
- The second call counts against the spending cap too. When it no longer fits, the details stay as they were, and the answer may still fit.
- A small model sometimes requests the same email twice. It is told so, and can take one back. If it does not, both wait for the owner.
- A conversation whose model does not answer keeps one of the worker's 16 places until it does. `arrokothi list` and the owner's page show the reason. The visitor reads your message after half a minute, and never the reason.
- A model that works out a number can get it wrong, and nothing checks it. A tool that calculates can do better, and needs nobody's yes. None comes with the program yet.
- An answer that comes out garbled, such as a broken tool call, is asked for again, at most three times in a row. Then the conversation ends as `FAILED`.
- Nothing is streamed. An answer appears when it is complete, and can have at most 21,333 tokens. One that reaches its limit is shown as far as it got.
- If the provider declines a request for safety reasons, the conversation ends as `FAILED`, and nothing of the answer is shown. The gateway does not try another model. The same happens if something else answers in the provider's place, such as the login page of a hotel's network.
- When a new version of the code changes what every agent is told, running conversations go on, but Claude no longer sees its earlier thinking.

## Third-party software

Used as dependencies, unchanged. Nothing is copied from them. The terms were read in the installed packages of these versions.

| Package | Terms | Used for |
| --- | --- | --- |
| asyncpg 0.32.0 | Apache-2.0 | Talking to Postgres |
| pixeltable-pgserver 0.7.2 | Apache-2.0. It contains Postgres 16.15 and 18.6 and pgvector 0.8.7, which are under the PostgreSQL License | Our own Postgres. On Macs only: its Linux packages also contain GNU Readline, which is under the GPL |
| fasteners 0.20 | Apache-2.0 | Needed by pixeltable-pgserver |
| platformdirs 4.16.0 | MIT | Needed by pixeltable-pgserver |
| psutil 7.2.2 | BSD-3-Clause | Needed by pixeltable-pgserver |
| fastapi 0.168.4, annotated-doc 0.0.7 | MIT | The web service |
| starlette 1.11.2, uvicorn 0.58.0, click 8.5.1 | BSD-3-Clause | Needed by FastAPI and to run it |
| rfc8785 0.1.4 | Apache-2.0 | Canonical JSON |
| jsonschema 4.26.0, with jsonschema-specifications, referencing, rpds-py, attrs | MIT | Checking arguments and results |
| pydantic-ai-slim 2.83.0, with pydantic-graph, pydantic, pydantic-core, annotated-types, typing-inspection, genai-prices, logfire-api | MIT | The agent loop |
| griffelib 2.5.0 | ISC | Needed by Pydantic AI |
| opentelemetry-api 1.46.2 | Apache-2.0 | Needed by Pydantic AI, anthropic and FastAPI. It reports nothing unless a deployment sets it up |
| anthropic 2.25.0 | Apache-2.0, and MIT for what is older than its version 2.0.0. It contains httpx-aiohttp 0.2.0 (BSD-3-Clause) | Claude's API |
| google-genai 3.12.0 | Apache-2.0 | Gemini's API |
| httpx2 2.18.2, httpcore2 2.18.2, idna 3.22 | BSD-3-Clause | HTTP |
| h11, anyio, jiter, docstring-parser, truststore | MIT | Needed by anthropic, httpx2 and the web service |
| sniffio 1.3.1 | MIT or Apache-2.0 | Needed by anthropic and google-genai |
| google-auth 2.63.7, requests 2.34.2, tenacity 9.1.4, distro 1.9.0 | Apache-2.0. requests has a NOTICE | Needed by google-genai |
| cryptography 51.0.1 | Apache-2.0 or BSD-3-Clause. Its binary package also contains OpenSSL | Needed by google-auth |
| certifi 2026.11.20 | MPL-2.0 | Needed by requests: a list of certificate authorities |
| urllib3 2.8.1, charset-normalizer 3.5.3 | MIT | Needed by requests |
| cffi 2.1.1 | MIT-0 | Needed by cryptography |
| websockets 17.4, pycparser 3.12 | BSD-3-Clause | Needed by google-genai and cffi |
| pyasn1 0.6.5, pyasn1-modules 0.4.2 | BSD-2-Clause | Needed by google-auth |
| typing_extensions 4.16.0 | PSF-2.0 | Needed by several of these |
| pytest, pluggy, iniconfig, ruff, pyright (bundles typeshed: Apache-2.0) | MIT | Tests only |
| packaging | Apache-2.0 or BSD-2-Clause | Tests only |
| Pygments, nodeenv | BSD | Tests only |
| TypeScript 5.9.3 | Apache-2.0 | Building the page only. Nothing of it is in the built files |
| openapi-typescript 7.13.0, with 31 packages | MIT, ISC, Apache-2.0 and Python-2.0 | Making the page's types only |

Whoever distributes the Apache-2.0 packages passes on their licence text and any NOTICE. The BSD, MIT and ISC packages ask for their copyright notice and licence text. For certifi, the MPL-2.0 asks to say where its source is, and to keep changed files under the same licence. The PostgreSQL License asks for its notice and text too, and pixeltable-pgserver leaves them out. So whoever distributes that package adds them.

Claude is a service under Anthropic's [Commercial Terms](https://www.anthropic.com/legal/commercial-terms), which the owner of the key accepts (read on 2026-12-25). They allow products for the customer's own users (section A.1). They forbid building a competing product with the service, and reselling it without approval (section D.4). In this code, each deployment uses a key of its own. Two uses are not reviewed: a hosted ArrokothI where one key serves several builders, and whether an agent platform can count as a competing product.

Gemini is a service under Google's [Gemini API terms](https://aistudio.google.com/docs/terms) (effective March 23, 2026) and [API terms](https://developers.google.com/terms), which the owner of the key accepts (read on 2026-12-25):

- Nothing confidential or personal may be sent on the free tier.
- An agent for visitors in the EEA, Switzerland or the UK needs the paid tier.
- An agent may not be part of a site or an app that is aimed at people under 18, or that they are likely to use.
- The service may not be used to develop models that compete with it. Its limits may not be circumvented, so ArrokothI uses one key and never switches to another for more requests.

The same two uses are not reviewed for Gemini either.

`tests/fakes/email` is a copy of the fake email service that this project wrote for its [durability spike](../../docs/research/2026-12-durability-spike.md).
