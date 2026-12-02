# K2.1 owner choice 01 — design check 01's findings and the six design questions

Recorded 2026-12-02 by the owner's planning session (Claude Code desktop, `claude-opus-5-5`).

## Context

[Design check 01](https://github.com/ArrokothI/arrokothi/blob/c095cb95/docs/development/work/K2.1/design-check-01.md)
(Codex GPT-6, branch `codex/k2.1-design-check-01` at `c095cb95`) returned **NOT APPROVED** for
[design 01](design-01.md) at `e4064a42`. It raised two P1 findings, D01-CHK-01 and D01-CHK-05, and
five P2 findings, D01-CHK-02, -03, -04, -06 and -07. It also gave a recommendation on each of
design 01's owner questions Q-A to Q-F. The planning session summarised the findings, the
recommended fixes and the recommendations, and asked whether to accept all of them as this owner
choice. The owner's words, verbatim:

```text
Accept all
```

D01-CHK-01 traces to [brief 01](brief-01.md). K21-1 promised that a fault sweep would show "all or
nothing", but 017 L-28 already records that an interrupted commit has no rollback. The planning
session wrote that sentence.

## Decisions

1. **K21-1 is amended (D01-CHK-01).**
   - **What the criterion now says.** An accepted Outcome's intents are recorded in the same in-process
     commit as its acknowledgment, progress, emissions and next state, and no fault-free observer sees
     one without the others. Under the existing fault sweep, bounded by L-28, the design states what
     inspection, exact replay, `pendingEffects`, `attemptEffect` and every later decision may do after
     each declared apply prefix, including the binding writes.
   - **What the sweep checks.** It compares the whole approved observation after every prefix, and it
     detects any attempt or adapter invocation for an Outcome whose commit did not complete. No
     attempt or send may come from an incomplete Outcome.
   - **What it does not claim.** Writing the intents together with the replay insert is not to be
     called whole-Outcome atomicity. No transaction mechanism is added. If this protection cannot be
     given within L-28 and K2.1's scope, the conflict returns to the owner.
2. **The binding is provisional (D01-CHK-05, Q-D).**
   - **The representation.** K2.1 uses an isolated test-mode binding representation. It keeps the
     immutable Effect ID and its originating proposal key.
   - **What stays open.** It does not make `correlation = Effect ID` a contract for K2.3's result
     Event, and it does not add a general fourth W-1 selector.
   - **What design 02 states.** The concrete representation, its provisional status, and the fact
     that K2.3 is free to replace it.
3. **The brief's wait wording is corrected (D01-CHK-06).** Brief 01's "a wait on an Effect ends only
   by deadline or cancellation" (decision 3 and Bounds) means the **Effect dependency** has no result
   ingress in K2.1.
   - **Effect-only waits.** A wait whose only eligible arms are Effect dependencies ends only by its
     deadline or by cancellation.
   - **Mixed waits.** Input subscriptions keep waking such waits under W-7, unchanged.
   - **Settlement.** Neither a wait deadline nor an Execution deadline settles an Effect or clears its
     completion obligation.
4. **The public API stays unchanged (D01-CHK-07).** The Effect control and inspection surface,
   `inspectEffects`, `pendingEffects` and `attemptEffect`, lives on an internal facade returned by the
   test factory. No method is added to the exported `ExecutionCoordinator`. The surface test compares
   the exported declarations, methods and construction paths.
5. **Design fixes without a decision (D01-CHK-02, -03, -04).** Design 02 adopts each finding's
   required change:
   - a finite guard against an admission callback re-entering the dispatcher, with its tests;
   - the cross-Effect report-isolation trace, including SPARK-39195's no-second-invocation fixture
     and how inspection shows the external result is still unknown;
   - the combined refusal-confidentiality cases.
6. **Q-A: the OPEN marker stays.** No dispatcher concept is introduced. The working answer (a
   host-pumped method plus exact attempt ownership) is recorded in 002.
7. **Q-B: completion is refused while intents exist.** In Effect mode, `complete` is refused while
   any intent exists, and `complete` never proposes new Effects. This is a temporary test-mode
   limitation; K2.3 replaces it with its disposition and accounting check. Earlier intents survive
   `fail` and cancellation.
8. **Q-C: no attempt after a terminal state.**
   - **Attempts.** No new attempt is made after COMPLETED, FAILED or CANCELLED. This is rechecked
     after the admission callback, and late reports on an exact original row are still accepted.
   - **`fail` with new Effects is refused.** That is this owner decision, not derived from the
     completion rule. `fail` is not refused because earlier intents exist, and it never erases them.
9. **Q-E: test attempt rows carry no receipt.** They carry no admission receipt and no acceptance
   position, and `admittedBy` names the test admission. They make no production-admission claim, and
   they do not reuse the Outcome receipt as proof of authorization. K2.2 introduces the real admission
   record and receipt before any public sending. The gap is recorded in 002 and 017.
10. **Q-F: the K21-8 search scope is narrowed by an inventory.** K21-8's search outside `work/`
    excludes three things:
    - the sealed K0 suites and fixture;
    - the archive;
    - historical K0/K1 scope rows.

    Every remaining hit is recorded with its disposition. The mechanism pages keep their target
    **Status** and introduced-by convention. L-41 stays, distinguishing the public K1 assembly's
    unchanged evidence limit from the private Effect-mode tests.

## Next

The implementer writes design 02 answering decisions 1–10. GPT-6 then does design check 02,
bounded to the changes from design 01 and to these findings. No code is written before design check
02 approves.
