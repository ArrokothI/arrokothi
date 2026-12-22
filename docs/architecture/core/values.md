# Values, codecs and canonicalization

Every page before this one leaned on this one without stopping to say so. [Identity](requests-and-identity.md#request-key-and-input-id) answers a repeated request from the recorded decision when the content is *the same*. [Activations](exchange.md#activation) carry *bounded* values. [Progress](state-and-recovery.md#progress) is pinned to the *version of its codec*. [Exact consent](authority.md#exact-consent) binds *validated arguments*. Each time, exactness was postponed. This page settles it. It says what counts as a value in the protocol, when two values are the same, how large a value may be, and which of several different things called "encoding" is meant.

The [architecture book](../README.md#looking-things-up) keeps this page for lookup on purpose. You can follow how an Execution is coordinated without it. It becomes necessary when a question turns exact: is this retry faithful, or a conflict? Why was an Outcome refused when nothing in it looked wrong? Could two conforming implementations disagree about whether two requests carried the same content? They cannot, and most of this page explains why.

## A first example

The application asks for the weekly report again, as on the [identity page](requests-and-identity.md#a-first-example), with the creation key `report-17`. This time look at the content of the request rather than its key. The initial input is:

```json
{"title":"Weekly report","week":37,"sections":["hiring","budget"],"reviewer":null}
```

The response is lost, and the application retries under the same key. The retry takes a different route. It passes through the application's HTTP gateway, which parses JSON and writes it out again in its own style:

```json
{
  "reviewer": null,
  "sections": [ "hiring", "budget" ],
  "title": "Weekly report",
  "week": 37.0
}
```

Not one byte lines up with the first request. The keys are in a different order, there is whitespace everywhere, and `37` has become `37.0`. Yet the Kernel answers the retry from the decision it already made, and exactly one Execution exists. The two requests carry the same value, spelled two ways. Before comparison, the transport adapter reduces each value to one fixed byte sequence, its **canonical form**. The Kernel validates those bytes itself, and the two canonical forms are identical.

Now change the story twice, and watch the same comparison say no.

- **A reordered list.** Suppose the retry were rebuilt by client code that sorts every array it touches, so `sections` arrives as `["budget","hiring"]`. That is a different value. The order of an array is part of what it says, and for this report it is the order of the sections. The same key with different content is a [conflict](requests-and-identity.md#request-key-and-input-id): nothing new is created, and nothing is quietly updated.
- **A dropped null.** Suppose the retry passed through a library that omits null fields, so `"reviewer": null` vanished. That is also a different value. "No reviewer" and "reviewer not mentioned" can mean different things. Unless the request's schema says it treats them alike, the protocol keeps them apart. Again, a conflict.

Later in the week, the report's Agent proposes an [Outcome](exchange.md#outcome) whose progress includes the full text of the board minutes it retrieved: about three megabytes. The Kernel rejects the Outcome, and since an Outcome is accepted whole or not at all, nothing in it is accepted. Nothing is trimmed to fit, either. The Agent tries again with the minutes left in the document store and an [artifact reference](hosts-and-resources.md#artifact-reference) in its progress, and the Outcome is accepted. Had the progress been 700 KiB and the Outcome's Emissions another 700 KiB, both would have passed the size limit: each value is measured on its own, and no rule on this page limits their sum.

Three different encodings touched this report, and it matters which is which:

- **On the wire.** The gateway wrote JSON its own way. That is a transport codec, and it may spell values however it likes.
- **Inside the Runtime.** The Agent keeps its continuation in a format of its own choosing. That is a progress codec, and only the Agent and its Driver can read it.
- **At the Kernel.** The Kernel validated canonical bytes to decide sameness and size. That is the canonical value encoding, and it is fixed exactly, down to the byte.

The rest of the page takes those in turn. [Codec](#codec) separates the three encodings. [Boundary value and root](#boundary-value-and-root) says which values the protocol governs. [Canonical form](#canonical-form) says when two values are the same, and [fixed semantic limits](#fixed-semantic-limits) says how large one may be. [In-process value capture](#in-process-value-capture) gives the extra obligations of one particular binding, and [the last section](#what-these-rules-do-not-cover) marks where these rules stop.

## Codec

A **codec** turns values into bytes and bytes back into values. The word gets used for three different jobs, and each job has a different owner and a different reason to change. Qualify the word every time:

| Qualified name | Owner | Job | What it answers |
|---|---|---|---|
| **Transport codec** | The protocol adapter | Carries an envelope as wire bytes and reads it back | How does this travel? |
| **Progress codec** | The Runtime or its Driver | Stores saved continuation and reads it back for compatible code | Can this work be picked up again? |
| **Canonical value encoding** | The Kernel protocol | Produces one fixed byte sequence per logical value | Are these the same, and how large is this? |

These three can change independently, and that independence is the point of naming them apart.

- **Changing the transport codec** changes how values travel, and nothing else. A deployment can move from JSON text to a binary envelope, add compression, or pretty-print its logs, and every value that decodes to the same logical value stays equal to what it was. The report's gateway could re-spell every request it forwards, and no retry would ever turn into a conflict.
- **Changing the progress codec** changes whether saved continuation can be read. That is why progress is [pinned to the codec version](state-and-recovery.md#progress) that wrote it, and why a change needs a [compatibility check](state-and-recovery.md#compatibility-and-migration) before restored progress runs. The Kernel records which version was used and keeps it with the progress, but never decodes anything with it, because it never needs to know what the progress means. The [Runtime contract](execution.md#runtime-contract) is a further, separate pin, and that page says why the two must not be confused.
- **The canonical value encoding** changes only through an explicit, versioned amendment to the protocol. Neither of the other two may alter it.

It helps to see what would break if any two were merged.

- **Wire bytes used for equality.** The report's gateway would turn a faithful retry into a conflict, simply by reformatting it.
- **Canonical bytes required on the wire.** Every transport would have to emit one exact spelling. No transport is required to.
- **The Kernel reading progress with its own encoding.** The Kernel would be interpreting continuation it does not own. Progress belongs to the Runtime, and the Kernel only holds it.

One consequence is easy to miss. An inline progress value takes part in two of these encodings at once. The Kernel canonicalizes it to measure it and to compare Outcomes, while the Runtime's progress codec is what gives it meaning. The Kernel handles the bytes and never learns the meaning. [Progress](state-and-recovery.md#progress) says why that split is safe.

The transport codec is deliberately left open. Wire format, framing and compression are choices for each implementation, and so are the storage layout and engine that hold accepted values. None of them affects the rules below. The rest of this page is about the third row of the table only.

## Boundary value and root

Not every piece of data in a running system is the protocol's business. A model's context window, a workflow's local variables and the bytes of a checkpoint all live inside the Runtime. What the protocol governs is the data that crosses between the Kernel and the parties it talks to. Those are the values that can be compared, recorded, retried and inspected. Each such value is a **boundary value**, and it has exactly one of these forms:

- `null`;
- a boolean;
- a finite number, as an IEEE-754 binary64 value;
- a string of well-formed Unicode;
- an array or an object whose members are, recursively, boundary values.

In other words, JSON's data model, with every ambiguous corner closed. That is enough to express configuration, arguments, progress, Emissions and the payload of an Event, in a shape that ordinary transports and languages already carry.

A **boundary-value root** is one whole value that the rules are applied to as a unit. The roots are:

- each individual value field of an Activation or an Outcome governed by this contract;
- each value in an Effect proposal;
- each Event payload;
- any other logical value the protocol explicitly brings under these rules.

The envelope around them is not a root. An Outcome is not one big value to be measured as a whole. It is a container of separate roots, each measured on its own, which is why the report's two 700 KiB fields passed. The envelope's own metadata adds nothing to the size of the roots it carries.

The same holds when content is compared. A whole create request or a whole Outcome is the same as another only when every root equals the root in the same place, and a field that is absent differs from any field that is present. Joining the roots' canonical bytes into one string and comparing that is a different test, and a weaker one. Take an envelope with two optional value fields: one that carries `[1]` in the first and nothing in the second joins to exactly the same bytes as one that carries nothing in the first and `[1]` in the second.

Three things are refused at this boundary, and all three are refused rather than repaired:

- **A number that is not finite.** `NaN`, `Infinity` and `-Infinity` are refused. They are not turned into `null`, and not into a string.
- **A string that is not well-formed Unicode.** A lone surrogate has no UTF-8 encoding. It is refused, not replaced with U+FFFD. On the wire a malformed string can arrive in two ways, as an escape such as `\ud800` that names a lone surrogate, or as bytes that are not valid UTF-8, and both are refused. Many UTF-8 decoders substitute U+FFFD for bad bytes by default. That is the forbidden repair, and it would turn different byte sequences into one string.
- **Anything outside the forms above.** Dates, byte arrays, functions and anything else a language might hand over are refused. None is coerced into something that happens to fit.

The refusals come before any identity or equality is computed. The reason for refusing rather than repairing is that a repair makes a decision on the caller's behalf. If `NaN` became `null`, a request carrying `NaN` would compare equal to one carrying `null`. Two requests that meant different things would then be treated as the same request, and the caller would never find out.

**Duplicate object keys** are a special case, because they exist only on the wire. Text like `{"a":1,"a":2}` can be written down, but no decoded object can hold two members named `a`, so a parser has to pick one and quietly discard the other. The protocol does not let it choose. A decoder rejects duplicate keys while it is decoding, before parsing has a chance to erase them. Every rule that follows can then assume a decoded value with nothing hidden in it.

Two keys are duplicates when they decode to the same string, not when they are spelled alike: `{"a":1,"\u0061":2}` has a duplicate key. A check on the raw spellings misses that case. JavaScript's `JSON.parse`, like many parsers, keeps the last value without a word, so on its own it cannot be the decoder.

A schema may constrain a value further: required fields, a numeric range, a string pattern. Those constraints narrow what a particular operation or payload accepts. They never widen what counts as a boundary value.

Data that is too large to cross inline is not squeezed across. It stays in an application-owned store, and a [reference](hosts-and-resources.md#artifact-reference) crosses instead. That is what the report's Agent did with the board minutes. The [size limit](#fixed-semantic-limits) below is the exact line between a value that may cross inline and one that must be named instead.

## Canonical form

**Canonicalization** turns a valid value into one fixed sequence of bytes. It serves exactly two purposes: deciding whether two values are equal, and measuring how large a value is. It is not a repair step. It runs only on a value that has already passed the boundary rules above, so it never has to decide what an invalid value "meant".

The central rule is short. **Two values are equal exactly when their canonical bytes are equal.** Everything the protocol calls "the same content" means this: a retried create request, a repeated input, a resubmitted Outcome, the arguments a person approved. However the values travelled, the comparison is made on canonical bytes.

A **hash** of those bytes can make a comparison cheaper or give stored content a name. A hash can also notice an accidental mismatch. It proves nothing else. A matching hash is not evidence of who sent something, of permission, or of consent. If the report's gateway logged a SHA-256 of every request, those digests would be handy for spotting a corrupted retry. They could never stand in for the editor's approval of a publication.

One use asks more of a hash. After a value's content is deleted, a [tombstone](state-and-recovery.md#retention-pin-and-tombstone) may keep only a digest of it, and that digest then decides alone whether a later request is an exact duplicate or a conflict. There it must resist deliberate collisions, not merely notice accidental ones, and it must cover the full canonical bytes. If someone can make a different request produce the same digest, that request is answered as a faithful retry.

### The rules

The canonical form follows [RFC 8785](https://www.rfc-editor.org/rfc/rfc8785), the JSON Canonicalization Scheme (JCS). Six rules fix every byte:

1. **Encoding.** UTF-8 JSON text, with no byte-order mark and no whitespace outside strings.
2. **Literals.** Exactly `null`, `true` and `false`.
3. **Order.** Object members are sorted by key. Keys are compared as sequences of UTF-16 code units, each treated as an unsigned 16-bit number, whatever the locale. Array elements keep their order, because array order is meaningful.
4. **Strings.**
   - Escaped: `"`, `\`, and the control characters U+0000 to U+001F. Five controls use their short forms, `\b`, `\t`, `\n`, `\f` and `\r`. Every other control is written `\u00xx`, with lowercase hex digits.
   - Not escaped: everything else, including `/`. It is written directly, as UTF-8.
5. **Numbers.** Spelled by the shortest round-trip conversion of ECMA-262 §7.1.12.1 with its Note 2, the operation current editions call `Number::toString`. RFC 8785 §3.2.2.3 adopts the same algorithm. The algorithm, not any summary of it, decides the spelling.
6. **Absent and null.** A member that is absent is not written at all. A member present with the value `null` is written as `null`. So the two are different values, unless a schema explicitly declares that it treats them as one.

Rules 1 to 5 are JCS, adopted rather than reinterpreted. If this page and RFC 8785 ever seem to disagree, this page has a defect; ArrokothI has no variant of JCS. Rule 6 and the use of canonical bytes for equality and size are ArrokothI's own rules. They are not claims about what JCS says.

Every encoder must produce exactly JCS bytes. The SDK capture wrapper uses the approved, unmodified JCS library on its validated snapshot. The Kernel core independently validates and re-encodes its owned parse: a JCS serializer alone cannot verify canonical input or recover duplicate keys erased by a general JSON parser. This project-written validator/encoder changes no encoding rule. A serializer built on `JSON.stringify` writes `NaN` as `null`, so the wrapper must reject it before serialization; the core rejects a non-finite number during decoding.

### The rules at work

**Order.** `{"b":2,"a":1}` and `{"a":1,"b":2}` are one value, with the canonical form `{"a":1,"b":2}`. `[1,2]` and `[2,1]` are two values. Object members are sorted, and array elements are not.

The key comparison uses UTF-16 code units, and the choice shows up with characters outside the Basic Multilingual Plane. Take an object with two keys, U+FFFD `�` and U+1F600 `😀`. By code point, U+FFFD is smaller, so a sort by code point or by UTF-8 bytes puts `�` first. In UTF-16, `😀` is the pair of code units `D83D DE00`, and `D83D` is smaller than `FFFD`, so the canonical form puts `😀` first:

```json
{"😀":2,"�":1}
```

In JavaScript, the default string comparison already works on UTF-16 code units, so ordinary sorting gets this right. In a language whose strings compare by code point or by UTF-8 bytes, each key has to be converted to UTF-16 before comparison. Otherwise that implementation computes a different identity for the same value, and a faithful retry becomes a conflict.

**Strings.** A string keeps its characters and loses only optional escapes. `"\u0041"` and `"A"` are the same one-character string, and the canonical form writes `A`. `"\u00e9"` and a raw `é` are the same string, and the canonical form writes the raw UTF-8 bytes. A tab is written `\t`, and U+001F is written `\u001f`.

**Numbers.** A number is a binary64 value, so every spelling that decodes to the same binary64 value is the same number:

| Arrives as | Canonical |
|---|---|
| `-0` | `0` |
| `1.0`, `1e0` | `1` |
| `1e20` | `100000000000000000000` |
| `1e21` | `1e+21` |
| `1e-6` | `0.000001` |
| `1e-7` | `1e-7` |

The `+` in `1e+21` is part of the canonical bytes. It is easy to tidy away, and dropping it would make two implementations disagree about both identity and size.

The same fact cuts the other way. A decimal spelling that carries more precision than binary64 can hold does not survive as written: if it decodes at all, what gets compared is the binary64 value it decodes to. `9007199254740993` and `9007199254740992` decode to the same binary64 value, so they are one value, and a request that changed one into the other would count as a faithful retry. An identifier that must survive digit for digit belongs in a string, not in a number. A spelling too large for binary64, such as `1e400`, has no finite value to decode to. It is refused like `Infinity`, not clamped to the largest finite number.

**Absent and null.** `{}` and `{"answer":null}` are different values. Their canonical forms are `{}` and `{"answer":null}`, two bytes against fifteen. That difference is what makes the report's dropped `reviewer` a conflict rather than a retry.

Two units of Unicode appear on this page, and they are deliberately different. Key *order* compares UTF-16 code units, because that is JCS's ordering rule. String *length*, in the limits below, counts Unicode scalar values, because that is a fair measure of text. Neither follows from the other, and each is fixed. So the convenient count is wrong in both directions: JavaScript's `length` counts UTF-16 code units and reports 2 for `😀`, which is one scalar value, and a UTF-8 byte count reports 4.

## Fixed semantic limits

Every boundary value is bounded, and the bounds are four exact numbers:

| Limit | What is counted | Maximum |
|---|---|---|
| String length | Unicode scalar values in each decoded string, and in each object member name | 65,536 |
| Entries | Direct children of one array or one object, not a total across the value | 4,096 |
| Depth | Nesting depth of each root, as defined below | 32 |
| Size | Bytes of each root's canonical form, measured separately | 1,048,576 (1 MiB) |

Depth is counted like this:

- a scalar (`null`, a boolean, a number, a string) has depth 0;
- an empty array or empty object has depth 1;
- a non-empty array or object has depth 1 plus the greatest depth among its members.

Member names add no level, and the root container counts as one level. So `[[[]]]` has depth 3, and `{"a":{"b":1}}` has depth 2. An empty array wrapped in 31 more arrays has depth 32 and passes. One more wrapper makes 33, and it is refused. Mixing arrays and objects changes nothing about the count.

All four limits apply at once. A value exactly at a limit passes that limit, and one unit over fails. Some cases at the edge:

- An object with one member whose name is 65,536 repetitions of `a`, and whose value is `null`, passes. Its canonical form is 65,545 bytes. With 65,537 repetitions, it is refused for string length.
- An Event payload whose canonical form is exactly 1,048,576 bytes passes the size limit. At 1,048,577 bytes, it is refused before acceptance. The metadata of the Event carrying it is not added to the payload's size.
- Two sibling roots of about 700 KiB each, in one Outcome, both pass. The Outcome is not refused merely because the whole thing exceeds 1 MiB.

A value over a limit is refused in the same way as any other malformed value. It is never truncated to fit. Truncation would accept content the sender never sent.

The limits are checked while a value is read, before unbounded expansion. For the live-object SDK wrapper, refusal cost has the metered meaning below; it is not a wall-clock or heap bound. The core instead caps byte input before copying and validates only owned data. This matters wherever a small input can stand for a very large value. A live object in the [in-process binding](#in-process-value-capture) can hold the same member in many places, which JSON text cannot. Thirty-two arrays, each except the innermost holding the next one twice, pass the depth limit and stand for a value of more than four billion arrays. Every occurrence counts in full toward the root's size, just as it appears in full in the canonical form. Such a value has to be refused once the running size passes 1 MiB, not after it has been expanded. A parsed YAML document with aliases produces exactly this shape.

In the SDK live-object wrapper, "cost" means **metered capture work**, not wall-clock time or heap
samples. Each root is captured with its own work meter. Every operation the wrapper chooses to perform
while capturing charges it: each observation of the caller's value, each piece of wrapper bookkeeping
whose amount depends on that value, and each diagnostic it records. An operation whose engine work
grows with a length charges that length. A string is charged before it is scanned, and an own-key
listing is charged as soon as it returns. The budget `B` is derived from the four limits: it is at
least the number of units any value within them consumes when it is accepted. So the meter never
refuses a valid value, and the four limits alone still decide validity. Once a root's meter passes
`B`, capture stops reading that root and refuses it. A stop is distinct from an ordinary refusal
that permits the next sibling. Every active capture frame propagates the stop before another
observation, snapshot write, pending-list allocation or finish operation. Only the crossing operation's
fixed accounting, one bounded stop issue, paired cycle unwind and fixed root refusal packaging remain.
The binding must keep that stop result distinct from every accepted value, including `false` and
`null`. Refusing a root therefore costs at most `B`
units plus the one operation that crossed it, which is no more than an acceptance at the limits may
cost. The same holds for every root a request carries, including roots captured before the request's
authority is decided. Each root has its own budget, and no aggregate budget applies. Timing and heap
measurements remain useful observations. They are not part of the claim.

Every unit stands for engine work bounded by a constant that depends only on the limits, apart
from the residuals below, because capture never runs a trap of a value that is itself a Proxy and
never invokes an accessor. **Every Proxy is refused before it is observed.** A Proxy is an object whose internal methods are caller-defined, so observing it would
run caller code inside an operation the wrapper cannot size. The binding tests for a Proxy before any
other observation of an object or function, at every depth. The test refuses it whatever its target
or handler, and also when it is revoked or callable, and no trap runs. Accessors are refused from
their descriptors without being called. This is a claim about capturing a boundary value, not about
the whole call into the Kernel. A host entry's request is [copied at entry](#in-process-value-capture)
under the host entry rules below. The Runtime's Outcome
envelope, and the wrapper's envelopes, are read under their own envelope rule, which lets an own accessor
or a Proxy envelope run code between root captures. Moving value roots to bytes does not remove that code
from envelope observation (L-09).

Four residuals remain outside the per-unit constant, and each is stated rather than claimed:

- **(R1)** The own-key listings of one object per root whose lengths are not known until they
  return: its symbols, then its names. Their charge stops the root if they pass `B`. A listing that
  completes within `B` sorts integer keys, at most a logarithmic factor per listed name.
- **(R2)** Host objects whose internal methods the host defines, such as interceptor-backed host
  objects. Their interceptors can forward to caller-defined code. For example, the global of a
  `vm` context created from a Proxy forwards its key listing and descriptors to that Proxy's traps.
  It is not itself a Proxy, so the Proxy test cannot see it.
- **(R3)** Member lookups in hash tables, which are expected rather than proven to cost a constant.
- **(R4)** Own entries that a listing walks but does not return, such as private names, or element
  storage that deleted indices leave behind. A listing is charged for the names it returns, so an
  object carrying many such entries costs more engine work per unit. With sharing, that cost
  repeats on every occurrence. No observation reports how many such entries an object has, so
  the SDK wrapper cannot meter them. R1, R2 and R4 concern the wrapper's caller-object traversal.
  The core receives bytes and never lists caller value objects; its ordinary maps still have
  engine-dependent cost, as R3 qualifies for wrapper capture.

Protection against hostile in-process code requires isolation or transport containment, and these
semantic limits do not provide it. The binding provides neither CPU preemption nor physical
containment. The meter changes no accepted value, canonical byte or diagnostic weight, and permits
no reuse of observations: each position is still observed at most once.

The cost also includes materializing a string during a character read. A bounded number of reads
does not suffice if the first read materializes an oversized representation in full.

The cost includes diagnostic construction and retention, not just accepted-value traversal. Bounding
a message after an unbounded property lookup or concatenation does not bound its construction. A
refused position must not leave a separate unbounded path or message in memory for every occurrence
in a shared graph. Diagnostic compression may retain bounded details plus exact counts of the
remaining reasons; it does not make an invalid value valid, change any accepted bytes, or waive
single observation. A summary describes the positions actually examined, never positions beyond a
traversal stop, whether the size limit or the work meter stopped it. The same cost obligation
applies when several roots are captured eagerly before a request's authority is decided; their
semantic budgets remain separate.
<!-- OPEN(implementation): diagnostic storage and the work meter for bounded refusal cost. The
SDK wrapper retains the first eight bounded details per root followed by exact occurrence
counts per remaining code, ordered by first remaining occurrence; paths are bounded before
construction and messages before retention. Type labels use only null/typeof classification, without
another structural or property observation of the caller value. Its unit table: visit 1, own-key
listing 1 + length, array element 1, object member (or listed out-of-range array index)
descriptor 1, object member read 1, string its
UTF-16 length (at most 131,072; a longer string is refused by length at no string cost), diagnostic
1. B = 3 × 1,048,576 = 3,145,728, derived from at most three units per canonical byte of each
accepted node; the costliest acceptance found costs 3,094,930 units, so B is a proven bound, not an
attained maximum. The meter stop is the issue code too_much_work. These wrapper choices are recorded in
BASELINE #value-refusal-diagnostics. Other bindings may choose a different representation and unit
table meeting V-D1; record a binding choice here and in its baseline without changing semantic
limits. Leave this marker while representation remains an implementation choice. open-choices.md §4 -->

These are *semantic* limits: they decide which values are valid. They make no promise about messages or bytes on the wire. No semantic limit applies to the sum of a message's roots, and no transport's byte size is guaranteed. A deployment may impose tighter limits on its transport, such as a smaller maximum request body. It may not silently redefine these four. If a transport limit could change which values the protocol considers valid, two deployments of the same protocol could disagree about validity. These numbers change only through an explicit, versioned amendment to the protocol.

It follows that these limits do not protect anything from an oversized message. One Outcome can carry many roots, each just under 1 MiB. A deployment that accepts messages from a party it does not fully trust, such as a Runtime in an [Isolated Execution](hosts-and-resources.md#isolated-execution), has to bound whole messages in its transport. A message refused there was never delivered. Its values were not judged invalid.

Why fixed numbers, rather than a setting for each deployment? The limits are stated at the semantic level, with exact units, so that a conformance fixture can build a case exactly at each limit and one past it, without waiting for any wire codec to exist. Fixed rules, fixed limits and fixed bytes together mean that "valid", "equal" and "too large" have one answer everywhere.

## Canonical-bytes core

Every core value-root consumer takes a `Uint8Array`: creation authority binding and initial input,
ingress payload, the three recovery availability lists, Outcome progress, each Emission, and result
or error. Before validation the core copies the exact view using captured native typed-array
operations. A length preflight refuses more than 1 MiB before allocation. Proxy or non-byte views,
detached storage and shared backing memory are refused; ordinary Buffer and subarray views work.
The caller's iterator, methods, species and property overrides are never consulted.

The core accepts only exact canonical UTF-8. It rejects malformed UTF-8, BOM, malformed Unicode,
decoded duplicate keys, noncanonical key/number/string spelling, whitespace, trailing data and
any semantic-limit violation. Parsing preserves decoded names until duplication is checked;
re-encoding the owned parse must reproduce the entire input. A refusal installs no value.

Accepted bytes, canonical text and size remain private. Every reader receives deeply frozen values
parsed from those bytes, including inspection, mailbox, Driver Activations, progress, Emissions
and terminal results. Later buffer mutation or transfer cannot alter identity or replay, and a
reader cannot change retained content. The core never recaptures a reader's value.

Caller-chosen identity fields are primitive strings, not JSON-quoted byte roots: creation key,
scope, Definition/Runtime/codec pins, input key/kind/subscription class and Emission key. They keep
the existing Unicode and string limits. Kernel-issued coordinates retain their own producer rule.

After trusted module initialization, validation, encoding and identity-text checks use captured
intrinsics, including number decoding and printing. Call-time global replacement or lexical
shadowing cannot change admitted content or equality. This requires genuine intrinsics at load;
it is not protection from pre-import poisoning or hostile code with ambient process authority.

The internal JSON transport adapter accepts up to 8 MiB of UTF-8 text, checks the cap before its
own copying/decoding, refuses decoded duplicate keys, then encodes and invokes strict core
validation. It can normalize whitespace or `37.0` to `37`; the core entry itself cannot. A future
transport must cap accumulation and decompression before constructing that input buffer. Decoder
metering is a recorded limit; no remote transport, request-wide semantic cap or wall-clock bound
is supplied here.

## In-process value capture

The sections above assume a value that has already been decoded. What has to happen before that point depends on how a value reaches the Kernel, not on what kind of value it is. Any root can arrive either way, whether it is creation input, an Event payload, an Outcome's progress or an Effect's arguments:

- **Over a wire binding,** it arrives as bytes, and a decoder turns them into a value. The duplicate-key rule applies there.
- **Through the SDK TypeScript wrapper,** the caller hands capture a live object. The wrapper produces canonical bytes, which then pass through the same strict core admission. The capture module stays internal; the SDK's public entry re-exports its `toCanonicalBytes` (see the [implemented baseline](https://github.com/ArrokothI/arrokothi-2026/blob/5a4b2a47/docs/development/002-implemented-kernel-baseline.md#16-application-sdk-above-core)).

A decoded value is plain data that nobody else holds. A live object differs in three ways:

- **It can still change.** The wrapper receives a reference, not a copy. After calling `create({ input })`, the caller can still set `input.count = 2`.
- **It can answer two reads differently.** A getter or a `Proxy` runs code on every read, so validation, canonicalization and storage could each see a different `count`.
- **It can hold what JSON cannot.** Plain JSON conversion drops or alters `undefined` members, symbol keys, array holes, Maps and Dates. For example, `{a: undefined}` becomes `{}`.

This section gives the binding's extra obligations. Together they turn a live object into the same kind of plain value a decoder would have produced, or refuse it. They are value-acceptance rules for this binding. They fix no wire format, and they do not replace the duplicate-key rule for decoders.

**One snapshot.** The binding reads the caller's value once, into one coherent, immutable snapshot. Everything else is derived from that snapshot:

- validation;
- canonical bytes and size;
- the content the Kernel retains;
- what inspection shows;
- what later Activations carry.

The caller's object is never consulted again. If the application submits `{count: 1}` and then changes its own object to `{count: 2}`, the accepted content still says `1`, and so do the canonical bytes that decided its identity. The core keeps and shows its own frozen parse of those bytes, with the same logical content as the wrapper snapshot. Canonicalizing what was retained reproduces the bytes that accepted it.

**What a snapshot may be made of.** In this binding:

- **Objects** have the ordinary object prototype or a null prototype. They hold their content as own, enumerable data members with string keys.
- **Arrays** have the ordinary array prototype. They hold an own data element at every position up to the length observed.

A member named `__proto__` is an ordinary member, and the snapshot keeps it as data. Copying it by plain assignment would set the copy's prototype instead, and the member would silently vanish.

Anything else is refused rather than silently dropped:

- every Proxy, before anything else about it is observed;
- forms outside those two, such as class instances, Maps, Dates and typed arrays;
- built-in objects that keep their content in internal slots, whatever their prototype: a Map, Date,
  typed array, boxed primitive or error given a plain prototype, an arguments object, a module
  namespace, a raw JSON object. These are recognized by engine tests of the internal slots, before
  any of their keys is listed, and never by a prototype, a constructor name or `Symbol.toStringTag`;
- accessor members, meaning getters and setters;
- array holes, and own array members outside its indices;
- symbol-keyed members, and non-enumerable members;
- cycles;
- members that are present with the value `undefined`.

Each refusal answers one of the three differences above. The `undefined` case also matters for equality: quietly dropping the member would turn it into an absent one, and [rule 6](#the-rules) says absent is a different value.

One gap is declared rather than closed. Some engine kinds keep content in internal slots that no
side-effect-free test can recognize. They are WeakRef and FinalizationRegistry objects, Temporal and
Intl objects, disposable stacks, iterators other than Map and Set iterators, iterator helpers,
WebAssembly objects, and platform classes whose state is in private fields or outside own
properties, such as Node's `KeyObject` and `CryptoKey`. Given a plain prototype,
such an object is captured by its own data like any other plain object, usually as `{}`. This is a
limit of the cooperative in-process contract, not a guarantee. A caller who re-prototypes one of
these objects has handed over the plain data it now presents.

**One reading or none.** An object can present two different stories about itself. A member's own data descriptor can disagree with what an ordinary property read returns. An array's length can claim a position the array does not own. Merely observing the structure can throw. The binding refuses such a value. It does not pick whichever reading happened to come first, and it does not repair the disagreement. A value that has no single reading has no single content to give an identity to.

**Cooperative serializer environment.** The wrapper keeps K1.1-correction-03's capture and
serializer behavior unchanged. Its temporary environment is restored after serialization, and a
failed setup refuses the value. But a global lexical binding such as `let JSON` can bypass property
restoration and steer the library. Wrapper fidelity therefore requires a stable cooperative realm;
frozen intrinsics and property pins alone do not establish it. The core validates the bytes it
receives, not the caller's original object, so it cannot recover data a disturbed wrapper changed.
This is L-01, not a core canonicality guarantee. Realm hardening and containment are separate work.

**A host entry copies its inputs first.** When an entry takes a caller and a request,
the Kernel copies both once before deciding. It uses own data fields. An accessor,
an inherited declared field, a Proxy holder or a Proxy prototype reached while looking
up a missing field fails the copy without calling the getter or trap. A holder that
owns every requested field needs no prototype lookup. Caller and approver lists
require non-Proxy arrays of own data elements. A policy rule instead keeps list
presence in its snapshot and validates the list content separately.

A Proxy in a scalar field or at a byte root reaches the field's content decision.
The Kernel takes its own copy of supplied bytes at entry and validates the content
at the field's usual turn. Scalar-only calls keep their own error channels.
An absent request takes the missing-field path. For the policy and ingress examples,
see [Host inputs](https://github.com/ArrokothI/arrokothi-2026/blob/5a4b2a47/docs/development/002-implemented-kernel-baseline.md#host-inputs-host-input-01).

**The Runtime's Outcome envelope is read differently.** A submit takes an envelope from the Runtime whose fields hold identity text, a destination, and byte roots. Wrapper callers also use envelopes around live roots. The core copies and validates each byte root immediately when its field is observed, before a later field accessor can mutate that buffer. The envelope's own fields are observed under a different rule, and the difference goes in both directions:

- **Inherited fields.** A field the envelope carries only through inheritance reads as missing, exactly as if it had been omitted. Ambient state somewhere up a prototype chain must not be able to supply a field the caller never wrote.
- **Accessors.** An own accessor on the envelope may run. The envelope boundary observes it as the caller's own answer. A boundary value would refuse an accessor; the envelope does not. Because an accessor can answer differently each time, each envelope field is read once, and that one answer is used for everything the call does with it: validation, authorization, lookup and what is recorded.

Keep the two apart. The envelope rule decides which fields the Runtime or the wrapper's caller supplied. Wrapper capture and core byte admission decide what value a supplied payload has. In an Outcome envelope or a wrapper envelope, own getters and Proxies can run code between roots; neither has an envelope-hardening claim (L-09).

## What these rules do not cover

The rules above compare boundary values, and they do only that. Several nearby comparisons belong to someone else.

**Sets.** In a boundary value, `[1,2]` and `[2,1]` differ, because array order is meaningful. A schema may declare that a particular field is a set, where membership matters and order does not. That is a property of that schema, applied by whoever interprets it. It is not a second equality rule on this page. Comparing such a field by its printed text rather than by its members is a known defect, described in [comparing a set is not comparing a string](https://github.com/ArrokothI/arrokothi-2026/blob/5a4b2a47/docs/development/015-structural-evidence-rules.md#comparing-a-set-is-not-comparing-a-string).

**Meaning.** Canonical equality is sameness of the value, not of what it means. `37` and `"37"` are different values, even if an application reads them identically. Two strings that render as the same accented letter are different values if one uses a precomposed character and the other a base letter plus a combining accent: canonicalization changes how a value is spelled, never which characters it contains. Whether two different values mean the same thing is for a schema or the application to decide, and canonicalization never decides it for them.

The same gap runs the other way. Values that look identical on a screen can be different values, such as a domain spelled with a Latin `a` and one spelled with a Cyrillic `а`. Comparing canonical bytes can confirm that what runs is exactly the value that was approved. It cannot confirm that the person approving could tell it from the value they expected. What an approval has to show belongs to [exact action consent](authority.md#exact-action-consent).

**Progress.** The Kernel canonicalizes an inline progress value to measure and compare it, and nothing more. What the progress means belongs to the Runtime, its [progress codec](#codec) and its [Runtime contract](execution.md#runtime-contract).

**Transport and storage.** How values travel and how they are stored are implementation choices, as the [codec](#codec) section says. The core retains canonical bytes in memory; whether a deployment persists them and how it lays them out remain storage choices.

**Authority.** No comparison on this page grants anything. Equal canonical bytes, or a matching hash, establish that two values are the same value. They say nothing about who sent it, whether it was permitted, or whether anyone approved it. [Content is not authority](authority.md#content-is-not-authority) owns that boundary.

This is the last concept page. The [mechanism reading path](../README.md) comes next: it specifies how the terms defined on these seven pages behave together.
