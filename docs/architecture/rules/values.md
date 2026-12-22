# Rules: values

This page serves the whole book. It states when the Kernel accepts a value, and when two values count as the same. Repeated requests ([chapter 9](../09-the-reply-is-lost.md)), exact consent ([chapter 5](../05-the-editor-approves.md)) and repeated Outcomes ([chapter 10](../10-two-workers-one-question.md)) all rest on the second.

## Terms

| Term | Meaning |
| --- | --- |
| Value | One piece of JSON data that crosses between the Kernel and whoever it talks to: one field of an Activation or an Outcome, an Effect's arguments, an Event's content. |
| Canonical form | The one exact sequence of bytes that [RFC 8785](https://www.rfc-editor.org/rfc/rfc8785) gives a JSON value, however it was written. |

What a Runtime keeps to itself, such as a model's context or a workflow's variables, is not a value in this sense. No rule on this page applies to it.

## Accepting a value

**When it applies.** A request, an Outcome or evidence carries a value to the Kernel.

**What the Kernel checks, in order.** The Kernel checks a value once, when it arrives. The first two checks happen while the value is read, before it is expanded in memory.

1. **Its size.** Each value stays within the size limit the deployment publishes, and within any other limit it publishes, such as how deeply a value may be nested. A value over a limit is refused. It is never cut to fit.
2. **Its form.** A value is `null`, a boolean, a finite number, a string, or an array or object of values. These are refused, not repaired:
   - an object that names the same key twice, even when the two are written differently, as `"a"` and `"\u0061"`;
   - text that is not valid Unicode;
   - `NaN`, an infinity, or a number too large for a 64-bit float;
   - anything a language offers beyond JSON, such as a date or raw bytes.
3. **Its schema,** where the operation, the request or the Runtime contract has one. A schema can narrow what is accepted. It never widens it.

**What it commits.** Nothing by itself. The decision that carries the value commits it. When a value is refused, that whole request or Outcome is refused.

The rules that follow from it:

- Each value is measured on its own. A request may also have a limit as a whole, which the deployment publishes too.
- A repair would decide for the sender what they meant. If `NaN` became `null`, two different requests would count as one.
- Data that is too large stays in a store the application owns. A [reference](hosts.md#rules-for-artifact-references) crosses instead.

**Open choices.** The numbers of the limits, the format in which values travel, and how they are stored.

## Comparing two values

**When it applies.** The Kernel has to know whether content is the same: a repeated request, a repeated Outcome, the arguments a person approved.

**What the Kernel checks.** Two values are equal exactly when their canonical forms are equal, byte for byte. A whole request or Outcome equals another only when each value equals the value in the same place. A field that is absent differs from any field that is present.

**What it commits.** Nothing. The answer is used by the decision that needed it.

The rules that follow from it:

- How a value was written does not matter: spaces, the order of an object's keys, `37` or `37.0`.
- What it says does. The order of an array matters, and `37` differs from `"37"`.
- A missing field and a field that is `null` are different, unless the schema says that it treats them alike.
- Numbers are 64-bit floats. `9007199254740993` and `9007199254740992` are the same number, so an identifier that must survive digit for digit is a string.
- Characters are never changed. An accented letter written as one character differs from the same letter written as two.
- Values are compared one by one. Joining their bytes and comparing the result is not enough, because two different requests can join to the same bytes.
- Where a stored [fingerprint](requests.md#terms) alone decides whether a request is a repeat, as with a [tombstone](evidence.md#keeping-a-tombstone), it covers the full canonical form, and its hash resists deliberate collisions.
- Equal content or an equal fingerprint shows only that two values are the same. It shows nothing about who sent them, whether that was allowed, or whether anyone approved.
- The Kernel compares and measures [progress](../02-who-writes-the-report.md) like any other value. It never interprets it.

**Cases.**

| Situation | Answer |
| --- | --- |
| A gateway rewrites a repeated request with other spacing and key order, and `37` as `37.0` | The same content, so a faithful repeat |
| A client sorts a list in the repeat | Different content under the same request key: a conflict |
| A library drops a field that was `null` | Different content, unless the schema treats the two alike |
| Two web addresses look the same on screen, but one uses a letter from another alphabet | Different values. What runs is exactly what was approved. Whether the approver could see the difference is a matter for [the consent screen](authority.md#binding-exact-consent) |

**Open choices.** Which hash a fingerprint uses.

## At a glance

| Situation | Answer |
| --- | --- |
| A value over a published limit | Refused, never cut to fit |
| A key named twice, invalid Unicode, or a number that is not finite | Refused, never repaired |
| The same content written differently | Equal |
| Another order in an array, or a field missing instead of `null` | Not equal, unless a schema treats a missing field as `null` |
| An equal fingerprint | The same content. No proof of the sender, of permission or of approval |
