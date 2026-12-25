# S1 Messages fake

Use `with provider("invented", "drop", "429") as model:` in a test. Send
non-streaming `POST /v1/messages` requests to `model.url` with the invented
credential. Each fault applies to one request. After the last fault, the
server answers normally. Inspect `model.ledger` for requests, generated
answers and bills in nano-dollars. The ledger lives outside the worker.

The visitor can say “I am Zoe. I need a quote. Call 555-0100.” and then
“Correction, my number is 555-0200”. The fake asks for missing fields,
requests an email, and replaces it on correction. It accepts a continuation
of any branch it answered. This lets a worker replay an interrupted turn.
It checks the entire earlier transcript, a stricter test than checking only
the [prefix of preserved thinking](https://platform.claude.com/docs/en/build-with-claude/preserved-thinking/prefix-checks).

| Mode | What the client sees | Bill |
| --- | --- | --- |
| `normal` | A message with text or tool calls | Usage |
| `drop` | Disconnect | Usage |
| `late` | The server waits for disconnect before attempting the reply | Usage |
| `half` | Half the promised JSON body | Usage |
| `502` | HTML from an intermediary | Usage |
| `400`, `401`, `429`, `500`, `529` | A provider error | Zero |

`as_gemini.py` puts the same fake behind Gemini's API. `tests/gemini.py`
translates each request and answer, and the ledger stays in the words of the
Messages API. The bill uses the prices of Gemini 3.5 Flash-Lite.

The fake independently implements a subset of the public
[Messages](https://platform.claude.com/docs/en/api/messages/create) and
[error](https://platform.claude.com/docs/en/api/errors) formats. It assigns
synthetic token counts and uses the [standard Opus 5.6 prices](https://platform.claude.com/docs/en/about-claude/pricing)
of $4 per million input tokens and $20 per million output tokens. It models
neither a tokenizer nor cache hits. No provider code, SDK, credentials or
service access are needed.
