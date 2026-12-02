# K2.1 — K21-8 claims inventory

K21-8 is a bounded text review, not a runtime theorem (design check 01). This inventory makes its
search deterministic under [owner choice 01](owner-choice-01.md), decision 10. A grep alone does not
prove prose true; the review reads each owner below.

## The search

From the repository root:

```bash
grep -rniE "refuses? Effects|Effects are K2's|Effects belong to K2|supports no Effects|K1 has no Effects" --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=archive . | grep -vE '^(\./)?(docs/development/work/|tests/conformance/k0/|tests/conformance/k0-candidate/|tests/fixtures/k0/)' | cut -d: -f1,2 | sort
```

Declared exclusions (decision 10):

1. the sealed K0 suites and fixture: `tests/conformance/k0/`, `tests/conformance/k0-candidate/`,
   `tests/fixtures/k0/`. E1 pinned them; they describe the K1 world and are unchanged at C;
2. the archive (`--exclude-dir=archive`) and the packet records under `docs/development/work/`;
3. historical K0/K1 scope rows: 007's K0/K1 rows, listed below with that disposition.

## Remaining hits at C

| Hit | Text, in short | Disposition |
|---|---|---|
| `docs/development/007-work-packets.md:78` | K0/K1 design-table row: K1 refuses Effects until K2 | Historical K0/K1 scope row (exclusion 3) |
| `docs/development/007-work-packets.md:183` | K1.2 packet scope | Historical K0/K1 scope row (exclusion 3) |
| `docs/development/kernel-ownership.md:117` | DX-7: the public entry still refuses Effects until K2.2 | Changed by K2.1; accurate |
| `mental-model/mechanisms/execution-cycle.md:107` | a profile that supports no Effects refuses one at envelope validation | Changed by K2.1; target statement, no status |
| `mental-model/mechanisms/lifecycle.md:38` | a profile that supports no Effects still enforces the completion rule | Changed by K2.1; target statement, no status |
| `packages/kernel/package.json:5` | Effect intents only behind an internal test factory; the public entry refuses Effects until K2.2 | Changed by K2.1; accurate |

## Owners and descriptions reviewed

| Text | Disposition at C |
|---|---|
| `mental-model/mechanisms/execution-cycle.md` | Final Outcome-acceptance paragraph rewritten: intents are independent records, dispatch reads only committed intents, attempts apart; the no-Effects profile's refusal kept. Status line unchanged (it already names K2.1) |
| `mental-model/mechanisms/actions.md` | "K1 refuses Effects" removed from the opening and the Status line (introduced-by convention kept); admission and sending now says sending starts from accepted intents only |
| `mental-model/concepts/actions.md` | Reviewed, unchanged. The `OPEN(unassigned)` dispatcher marker stays (decision 6); the working answer is in 002 |
| `mental-model/mechanisms/waits.md` | One sentence: a same-Outcome Effect reference, bound at acceptance; Effect-only waits end by deadline or cancellation until result ingress (decision 3) |
| `mental-model/mechanisms/lifecycle.md` | "K1 has no Effects" replaced by the profile statement |
| `mental-model/rewrite-index.md`, `mental-model/sources.md` | OA/EF rows name Effect intents and the refusal where Effects are unsupported |
| 002 | Summary, the Outcome API's `effects` sentence, and a new "Effect intent API (K2.1, test mode)" section, including the dispatcher working answer |
| 017 | L-41 rewritten (public assembly's constant `[]` versus private Effect-mode evidence); L-28 gains K2.1's sentence; L-46 to L-49 added |
| `packages/kernel/src/index.ts`, `coordinator.ts`, `outcome.ts` headers; the coordinator's CX-3 note | Rewritten to name K1 mode and Effect mode. Test-body comments in pinned test files are left as written, so their adoption spans stay unchanged |
| `docs/development/kernel-ownership.md` DX-7 | Rewritten |

Unchanged on purpose: the K1-mode refusal message `Effect proposals are not supported before K2`
(pinned by `tests/conformance/k0-candidate/conventions.test.ts` and K0 scenarios), and ABL-5's anchor in
`outcome.ts`, which still occurs exactly once.
