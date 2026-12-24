# Checking the effect chain

[Effects.tla](Effects.tla) follows one Execution from a proposed email to what the Execution learns about it. TLC explores the orders in which the Kernel, two workers and a service can act. The [effect rules](../../docs/architecture/rules/effects.md) separate admission, sending and settlement. The service's count of emails is separate from what the Kernel knows.

## Results

The three service promises passed all six checks within the bounds below. A finite key lifetime allows a duplicate even when the Kernel admits the retry in time. The deliberate unsafe retry provides a control.

The model describes the design as it was before two checks were added on 2026-12-24: a [time limit on starting a send](../../docs/architecture/rules/effects.md#which-worker-admits-and-sends), and no retry near the end of the service's window. They prevent the *frozen* case below, which [test_late.py](../test_late.py) shows with a real worker. A send that starts in time and arrives late remains.

| Service and rule | Generated | Distinct | Depth | Result |
| --- | ---: | ---: | ---: | --- |
| No promise | 6,251,435 | 782,370 | 28 | Pass |
| Same key forever | 20,420,811 | 2,629,026 | 30 | Pass |
| Lookup only | 7,331,387 | 903,978 | 28 | Pass |
| Expiring key | 58,549 | 16,594 | 11 | `AtMostOnce` violated |
| Expiring key, frozen first worker | 722,989 | 166,084 | 14 | `AtMostOnce` violated |
| No promise, unsafe retry enabled | 27,466 | 8,034 | 10 | `AtMostOnce` violated |

Depth counts states including the initial state. The successful runs exhausted the queue and finished the temporal check. TLC stopped the other runs at the first violation. Their counts and the particular shortest trace can vary with scheduling. The longest run took 3 minutes 54 seconds with three TLC search workers.

## Run it

From the repository root, use Java 21 and the official [TLA+ tools v1.8.0 release](https://github.com/tlaplus/tlaplus/releases/tag/v1.8.0). This run used Java 21.0.2 and TLC `2026.12.24.010009`, revision `8650790`. The [tools license](https://github.com/tlaplus/tlaplus/blob/v1.8.0/LICENSE) is MIT. The jar is a separate, unchanged checking tool. It includes its own component licenses and notices. No jar or tool source is distributed here.

```sh
cd tests/model
work=$(mktemp -d ./.tlc.XXXXXX)
curl -fL https://github.com/tlaplus/tlaplus/releases/download/v1.8.0/tla2tools.jar -o "$work/tla2tools.jar"
echo "146093074e502bcb04763af8c32bb70d29f7ce7bc1a0f1107b139725385dcf89  $work/tla2tools.jar" | shasum -a 256 -c -
```

After the digest check prints `OK`, run the following in the same shell. [Effects.cfg](Effects.cfg) selects the service without a promise. Each generated configuration changes only the indicated constants. The last three runs should each exit with code 12 and print a trace ending in two emails for one action.

```sh
check_effects() {
    sed -e "s/Promise = \"none\"/Promise = \"$2\"/" \
        -e "s/UnsafeRetry = FALSE/UnsafeRetry = $3/" \
        -e "s/FrozenOnly = FALSE/FrozenOnly = $4/" \
        Effects.cfg > "$work/$1.cfg"
    java -XX:+UseParallelGC -Xmx1800m -cp "$work/tla2tools.jar" tlc2.TLC \
        -workers 3 -fp 0 -noGenerateSpecTE -metadir "$work/states" \
        -config "$work/$1.cfg" Effects
}
check_effects none   none   FALSE FALSE
check_effects once   once   FALSE FALSE
check_effects lookup lookup FALSE FALSE
check_effects window window FALSE FALSE
check_effects frozen window FALSE TRUE
check_effects unsafe none   TRUE  FALSE
```

## Bounds and assumptions

- One Execution can propose two independent, required actions. Each immutable request stands for its action ID, principal, operation and version, account and complete email. The sole eligible approver can say yes or no once per action. The two request identities let TLC check that a yes for one cannot cover the other. Policy, identity and argument validation are fixed.
- There are **two admissions in total**. Both actions can be in flight together, or one action can get a second attempt while the other is still unadmitted. A third attempt, two independent retries and an unbounded stream of proposals are outside the check.
- The model starts just before the [acceptance of Outcomes](../../docs/architecture/rules/exchange.md#accepting-an-outcome). It omits Runtime computation, tokens, repeated client requests and storage failures. Proposal and withdrawal represent accepted decisions. Withdrawing and replacing in one Outcome can be represented by adjacent steps. Other orders are allowed too.
- Workers A and B share one admission lock. A starts with it. Either worker may freeze, wake or crash. A dead worker never returns. A surviving worker can take over when the holder is frozen or dead. An armed attempt belongs to its original worker. A request on the wire and the service's answer can each be delayed independently.
- A timeout or [takeover](../../docs/architecture/rules/recovery.md#reconstructing-what-a-crash-interrupted) can leave an unknown result. The service may act or reject the attempt. Either answer can be lost. A negative lookup changes nothing. A trusted answer can arrive independently of the sending worker. A person may confirm a recorded send, confirm rejection only if every attempt was refused, or give up without claiming certainty. Reports are truthful. Contradictory reports, result schemas, compensation and transfer to another owner are outside the model.
- In `once` the service remembers a key forever. In `window`, `Forget` represents time passing after the first email. It ends both retention and retry eligibility. It cannot recall admitted requests. There is no upper bound on delay. `FrozenOnly` restricts forgetting to the case in [a frozen first worker](../../docs/architecture/rules/effects.md#retrying-an-action). `UnsafeRetry` deliberately permits a fresh admission under uncertainty without provider protection.

## What TLC checks

| Property | Meaning |
| --- | --- |
| `AtMostOnce` | The service acts at most once per logical action, including after a late arrival. |
| `ExactConsent` | Each attempt and each email has [the yes for its exact request](../../docs/architecture/rules/authority.md#binding-exact-consent). |
| `AdmissionFence` | A monitor compares successive admission counts with the previous withdrawal or cancellation fence. An already admitted attempt can still send. |
| `HonestFailure` | A definite failure excludes both a prior email and any request still on the wire or held by a worker that can send. |
| `NothingOwed` | [Completion](../../docs/architecture/rules/lifecycle.md#accepting-completion) requires every proposed action to be closed, known or abandoned, with no news left to handle. Failure leaves open actions in place. Cancellation fences them. |
| `Mailbox` and `EventuallyTold` | Changes to the action record independently create a duty to tell the live Execution. Its [wait](../../docs/architecture/rules/waits.md#waiting-for-an-effect) ends in the same decision, and a fair scheduler eventually delivers the batch unless failure or cancellation ends the Execution. |

The Runtime waits for all its proposed actions. Membership in `mail` for each action stands for all its unhandled news, including unknown results and later corrections. Delivery acknowledges the whole batch. This abstraction checks readiness and eventual delivery at action granularity. It does not count individual Event rows or check their order. Only delivery has weak fairness. It abstracts a scheduler that can always handle a ready batch, even if both modeled senders have crashed. No approval, recovery, send, answer or completion is guaranteed. A terminal state or a permanent wait may stutter, so deadlock checking is off.

## Read a failing trace

Each trace prints the old and new facts as successive states. Follow the attempts of the action whose `emails` entry reaches 2. An `armed` worker has recorded the attempt. A request on the `wire` can reach the provider independently. A `receipt` means the service acted or recognized the key. The Kernel still has to learn the answer.

- **Window.** A reply was lost. The retry was on the wire before the key expired. It reached the service after expiry and produced the second email.
- **Frozen.** A froze while armed. B acquired the lock, recorded uncertainty and got the retry through. The service forgot the key. A woke and sent the original.
- **Unsafe.** The first email went out and the answer was lost. With the retry guard deliberately relaxed, a second admission led to a second email at a service that ignores keys.
