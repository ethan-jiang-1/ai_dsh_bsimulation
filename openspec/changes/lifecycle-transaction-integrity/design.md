# Design

## Context

Plane: deterministic software plane. One CLI handler set (`scripts/bsim/commands/`),
one state authority (`src/lib/state.ts` `mutateState`), one audit writer
(`src/lib/ledger.ts` `appendCheckLog`).

- Checked rejected: run (R-019 single state writer, R-021 log-first publish). None forbids this repair.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-774 | `publish` on a blocked run | no `publish \| FAIL` row | `tests/lib/delivery/publish.spec.ts :: every publish refusal appends exactly one FAIL row` |
| BUG-768 | `decide` with a broken compass | ledger row survives the failure | `tests/cli/commands.spec.ts :: a decide whose compass derivation fails leaves no decision row and no state change` | pending |
| BUG-780 | `advance` with an unwritable `logs/checks.md` | phase committed, exit 2, no retry | `tests/cli/commands.spec.ts :: a failed audit append never reports a transition that committed` | pending |
| BUG-773 | `session` on a pack-mismatched case | state written anyway | `tests/cli/commands.spec.ts :: session refuses a pack-mismatched case before writing state` + `tests/lib/host/host-session-link.spec.ts :: the host session link refuses a pack-mismatched case` | pending |
| BUG-779 | `research plan` on a closed case | artifact rewritten | `tests/cli/commands.spec.ts :: research plan refuses terminal or blocked cases` | pending |
| BUG-765 | re-advance a closed candidates-route review | refused | `tests/lib/run/review-route.spec.ts :: re-entering the phase the run is already in is an idempotent repair` | pending |

## Goals / Non-Goals

- Goal: one commit skeleton, one pre-write guard, one audit row per outcome.
- Non-goal: new gates, audit format changes.

## Decisions

- **The audit row is part of the commit, not a follow-up**: `advance` currently mutates then appends; the append must happen inside the same failure boundary so a failed append leaves no transition.
- **Preconditions belong to the skeleton**: `session` and `research plan` each skip a guard their siblings run; the guard is one function, not a per-command obligation.
- **The same-phase branch compares the target**: `reviewRouteProblem` receives the current phase, so a re-entry to the phase it is already in can never satisfy a "must be validated" rule.
- 明确不做：no receipt signing, no new gate.

## Alternatives

- Wrap every handler in a retry: hides half-commits instead of preventing them.
- Promote to openspec/rejected/: no (local; the durable prohibition is R-019 and no new route was evaluated)

## Risks / Trade-offs

- A command that used to succeed after a partial failure now refuses; operators see an error instead of an inconsistent success. That is the repair.

## Migration Plan

none: no artifact format or spec identity moves.

## Open Questions

none

## Status note (round 49)

What this landing actually contains, versus what the proposal says:

- **Delivered:** every publish refusal writes exactly one FAIL row (both the pack and the blocked/superseded branches; 774); the session link runs the pack guard in the writer, so the host path is covered too (773); `research plan` refuses blocked/superseded/closed cases (779, guard in the CLI rather than `writePlan`); a same-phase re-advance is an idempotent repair (765).
- **Not delivered:** the proposal's "one commit skeleton" and "one pre-write guard". `decide` (768) still appends the ledger row before the state commit, and `advance` (780) still appends its audit row before `mutateState` — both are window-swaps. `mutateStateWithAudit` was written and its atomicity proof passed, but four existing suites pin the behaviour when `logs/checks.md` is unwritable, so the helper cannot land until that contract is decided.
- **Two carries:** 773's guard in `attachSession` is the right owner; 779's guard should move into `writePlan` once the terminal predicate is refactored wording-preservingly (see the round-48 notes: `block_disposition` must stay exempt and `navigation.e2e.ts` derives advice from those sentences).

## The audit/ledger sink question, answered

When a state commit is refused (unwritable `CURRENT.md`, missing `DECISION.json`, a
directory where `FINAL.md` belongs), **the appended row must not exist**. The card
says so, and the contract is the same one `BUG-774` and `BUG-780` established: a row
is a claim about what happened, so a row without the fact is a false claim.

That makes the four colliding suites' assertions load-bearing, and each must be
classified before `appendDecision` is wired to the helper:

| Suite | What it pins | Verdict |
|---|---|---|
| `advance --to validated … leaves state at candidates` | a refused gate leaves the phase | consistent with the answer (no row, no state) |
| `rerun preserves H0 …` | rows survive an iteration rotation | consistent: the rotation commits, then rows follow |
| `decide adopt fails closed on missing DECISION.json` | an unsatisfied guard throws | consistent: the throw precedes the commit |
| `brief --write preflight … atomically` | a directory-swapped deliverable aborts the write | consistent |

So the four are **not** asserting that a row may outlive a refused commit; they are
asserting refusals that must happen *before* the commit. The earlier wiring failed
because it moved the append into the transaction but left the ledger row's
computation **after** the checks that can throw — the row text was built, then the
transaction ran, then a later refusal left the row already appended by the helper.

**Next attempt:** build the row, run every validation, then call
`mutateStateWithAudit(…, { append: { file: 'decisions/DECISIONS.md', text: row } })`
as the last statement, with no earlier `appendContained` call anywhere in the path.

### Correction: the compass reads the ledger

Wiring `appendDecision` to `mutateStateWithAudit` made the four suites pass, but
`tests/lib/host/host-typed-tools.spec.ts` then failed on the `structure` gate. The
reason is the one from round 37, now precise: **`deriveCompass` reads the decision
ledger** (`readCompassFacts` → `review_route`), and it runs *inside* the transaction,
before anything is on disk. Putting the row in the same transaction therefore
derives a compass that cannot see the row it is about to commit.

So 768 needs one more thing before the helper can carry it: the compass must be
derived over a view that already includes the pending append. Two shapes are open —
(a) let `mutateStateWithAudit` accept an override for the files the derivation
reads (append first into an in-memory case view), or (b) derive the compass in
`appendDecision` **after** a dry-run that includes the row, then pass the text in.

Either way, the ordering constraint is: `row computed → validations → compass sees
row → one transaction`. Not "append inside the transaction", which is where this
round stopped.
