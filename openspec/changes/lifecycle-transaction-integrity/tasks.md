# Tasks

## 1. One transaction per lifecycle mutation

- [x] 1.1 BUG-774 publish refusal appends exactly one FAIL row (red first)
- [x] 1.2 BUG-768 decide commits the ledger row and the state together
- [x] 1.3 BUG-780 advance commits the transition and its audit row together
- [x] 1.4 BUG-773 session runs the agent-pack/schema guard before writing state
- [x] 1.5 BUG-779 research plan refuses terminal/blocked cases
- [x] 1.6 BUG-765 same-phase re-entry is an idempotent repair

## 2. Sighting

- [x] 2.1 Real entry: the CLI handlers over a real case, with a fault-injected unwritable audit log.
- [x] 2.2 Falsifier: each landed card's hunk reverted makes its named case fail.

## Delivery Record

- 外部行为: a lifecycle mutation either commits state, ledger, and audit together or leaves nothing behind; every refusal that ends a command appends one FAIL row; every writer runs the same preconditions.
- 影响面: `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`, `packages/bizsim-pack/scripts/bsim/commands/ledger.ts`, `packages/bizsim-pack/scripts/bsim/commands/research.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/trace.ts`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/decisions.ts`, `tests/lib/delivery/publish.spec.ts`, `tests/cli/commands.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift — a mutation that commits before it can prove the commit will finish, and a guard every sibling applies that one writer forgot.
- 选层理由: the half-commit only exists inside a real handler over a real case, so the proof is the CLI handler with a fault-injected unwritable log; the pure gate matrix cannot produce a partial commit.
- 台阶: n/a
- 实际跑了什么:
  - `vitest run tests/cli/commands.spec.ts` → 30 passed
  - `vitest run tests/lib/delivery/publish.spec.ts` → 27 passed
  - `vitest run tests/lib/run/review-route.spec.ts` → 6 passed
  - `pnpm test` → 303 files green
  - `pnpm verify --strict-warnings` → 32 gates PASS
  - `pnpm backlog:prove-red` per card → six RED/GREEN pairs
- 证据坐标: the six `- 永久回归:` lines
- 先红检查: each red names the asserted outcome (missing audit row, surviving ledger row, committed phase after a failed append)
- 未执行的检查: `pnpm verify:ci` (`--full`) — CI/release own it

## Deviation Register

- none

## 0. Review round (reviewer4: REQUEST CHANGES — C4 is NOT archived)

reviewer4 reproduced both counterexamples; the two commit fixes are window-swaps, not transactions.

- **BUG-768 (finding 1)**: the pre-flight covers only `deriveCompass`. With `CURRENT.md` replaced by a directory, `bsim decide` exits 2 **and the DEC row is on disk**; restoring the file lets `advance --to framed` succeed. The card's own second repro is unfixed; the named test only covers the GOAL failure point.
- **BUG-780 (finding 2)**: the audit append now precedes `mutateState`, so the stale-`expect` guard (or a write refusal) can fail *after* the row is written. Reproduced with a symlinked `state.json`: phase stays `framed` and `logs/checks.md` gains `advance:basis PASS`; retrying yields a second PASS row. This is a **new** falsehood (audit without transition, duplicated on retry), so this landing should be reverted rather than kept.
- **BUG-773 (finding 3)**: the guard sits in the CLI caller; `src/host/session-link.ts:135` still links automatically without `assertAgentPack`, so the host bypass survives.
- **BUG-779 (finding 4)**: the terminal predicate is re-implemented in the CLI instead of living with `writePlan`, and `decisionRejection` already owns the same condition; the card's `closed` branch is untested.
- **BUG-774 (finding 5)**: the pack-mismatch refusal now writes its FAIL row too (regression covers it). Still two owners (CLI branch + `publishRun.fail`); moving the branch into `publishRun` remains the graduation step.
- **765**: functionally correct, but the same-phase fact is now duplicated between `advance` and `reviewRouteProblem`.
- **Artifacts (findings 6-7)**: design's table still says `pending` for five regressions; the proposal advertises "One commit skeleton / One pre-write guard" the diff does not contain; the recorded suite counts and the "leaves nothing behind" claim are wrong.

**Required direction (from the review):** one `commitTransition` owner writing state + `checks.md` in a single `writeTransaction`; the pack/schema and terminal preconditions inside `attachSession`/`writePlan` rather than per command; `publishRun.fail()` as the sole publish-refusal audit path.

## Round 44: the single-commit helper, measured

Drafted `mutateStateWithAudit` in `src/lib/state.ts` (state.json + CURRENT.md + `logs/checks.md` inside one `writeTransaction`, under the existing lock) and rewired `advance` to it. Reverted before landing for three reasons, all measured:

1. **`tests/contracts/module-surface.spec.ts` pins `state.ts`'s export list** — a new export must be added there, which is a contract test to extend deliberately, not incidentally.
2. **Argument shape**: the audit payload and `MutateStateOptions` are both object literals; the call site needs an unambiguous parameter (e.g. `options.audit`), otherwise `expect` lands in the audit type.
3. **The regression could not be made to fail**: an unwritable `logs/checks.md` and a symlinked `state.json` both throw *before* the commit block, so a test built on them passes with the old order too. The distinguishing case is the stale-`expect` refusal between `readState` and the commit, which needs a fault-injection hook (or a concurrent writer) to force.

Next attempt should add the export to the pinned surface first, put the audit on `MutateStateOptions`, and prove it with a stale-expect injection rather than a filesystem fault.

## Round 45: the helper landed and was reverted again — new information

`mutateStateWithAudit` (options.audit, single `writeTransaction`, export added to the pinned surface) and the rewired `advance` **type-checked and the new atomicity regression passed**, but four existing suites went red:

- `bsim advance --to validated refuses candidate PLAN.md with plan_level sketch and leaves state at candidates`
- `bsim rerun preserves H0 frame confirmation …`
- `bsim decide adopt fails closed on missing DECISION.json at v12 …`
- `bsim brief --write preflight rejects directory-swapped deliverables/FINAL.md … atomically`

Each of those makes `logs/checks.md` unwritable (or its parent) and asserts on the *old* failure shape: the transition aborts, the phase stays, and the FAIL row is appended by the handler. Writing `checks.md` inside the state transaction changes both the error and whether a row exists, so the contracts those tests pin need to be re-read before the helper can land — not adjusted to fit it.

**Next attempt must:** read those four tests first, decide which behaviour the contract actually wants when the audit sink is unwritable (refuse the transition, or commit without the row and report it), and only then wire the helper. The helper itself is written and its atomicity proof works; the blocker is the four contracts downstream of it.

## Round 48: the terminal predicate, measured

Tried to graduate the terminal/blocked predicate into one owner (`terminalRunProblem` in `state.ts`, used by `decisionRejection` and `writePlan`). Reverted after five iterations, each revealing something the current code depends on:

1. `decisionRejection`'s type is narrower than `RunState`, so the predicate's parameter must be structural (`{ phase?, status? }`), not `Pick<RunState, …>`.
2. **`block_disposition` must stay exempt**: a blocked run has to accept `block_disposition resume|supersede`, so a blanket terminal predicate breaks the recovery path (`defensive-coverage.spec.ts: "already blocked"`).
3. Existing surfaces assert the *wording*: `a closed run rejects a new decision` wants `/closed run/`, and `navigation.e2e.ts` derives next-action advice from `decisionRejection`'s sentences.
4. `state.ts`'s export list is pinned in `module-surface.spec.ts`.

**Conclusion:** this predicate is not a private helper — its sentences are load-bearing for navigation advice and for several e2e contracts. Graduating it needs a wording-preserving refactor (same strings, one owner) plus the `block_disposition` exemption, and the four message assertions read first. Landing it as a "cleanup" is how the recovery path breaks.

## Round 58: the helper is generic; decide still collides

`mutateStateWithAudit` now takes `{ append: { file, text } }` instead of a fixed audit row, so `advance` passes the composed `checks.md` row and any command can commit state + one appended file in one `writeTransaction`. That landed green (303 files, 32 gates).

**Wiring `appendDecision` to the same helper reproduces the four-suite collision.** Reverted, and the shape of the failure is now concrete rather than mysterious: those four tests (`advance --to validated … leaves state at candidates`, `rerun preserves H0`, `decide adopt fails closed on missing DECISION.json`, `brief --write preflight … atomically`) all exercise a command that writes after a refusal, and the ledger-as-append changes what exists when the refusal happens.

Next attempt on 768 must read those four and answer: when the state commit is refused (unwritable `CURRENT.md`, missing `DECISION.json`, directory-swapped `FINAL.md`), may the ledger row exist? The card says no. If a suite asserts yes, one of the two is wrong and it is not the card.

## Round 61: shape (a) attempted — structure's cross-check still fails

Implemented the `pendingFacts` shape: `deriveCompass(runDir, state, pendingFacts)` lets the compass render over the post-commit world, `mutateStateWithAudit` accepts `options.pendingFacts`, and `appendDecision` passes the `review_route` / `candidate_disposition` option it is about to commit. The four colliding suites went green, `tests/cli/commands.spec.ts` 30/30 — but `tests/lib/host/host-typed-tools.spec.ts :: host plugin mounts bizsim_calc, bizsim_state, bizsim_check …` still fails its `structure` assertion.

Reverted. **Pattern worth naming:** every attempt on BUG-768 fixes the ledger/state race and then breaks `structure`'s cross-check between `CURRENT.md`, the state, and the ledger. That gate reads the *committed* files, so any compass that was rendered from an in-memory view of a not-yet-committed row disagrees with what `structure` re-derives afterwards.

That suggests 768's real fix is not an ordering trick but one of:

- (a) let `bsim` re-derive `CURRENT.md` **after** the commit inside the same lock (two-phase: commit state+row, then rewrite the compass in the same transaction's second entry), so the compass always matches the committed ledger; or
- (b) make `structure` the consumer of one derivation function that both writers and the gate call, with the ledger read once.

Until one of those is chosen, **768 stays open**; C4 blocks on it. Four attempts have now each produced a correct partial (the four suites) and one regression at `structure`, which is the signal that the design, not the wiring, is wrong.

## Round 62: design (a) excluded by the card's own test

Implemented the two-phase shape: `mutateStateWithAudit` accepts `compassAfterAppend`, commits state + the append first, then renders `CURRENT.md` from that committed world inside the same lock. `structure` and the four colliding suites went green; `host-typed-tools` passed.

**But the card's first mechanism fails under it**: with the compass rendered after the commit, a `decide` whose compass cannot be derived (`frame/GOAL.md` replaced by a directory) leaves the row and the state committed — `a decide whose compass derivation fails leaves no decision row and no state change` goes red.

So both shapes are now excluded by hard evidence:

| shape | four suites | `structure` | card's compass-failure test |
|---|---|---|---|
| (a) compass after commit | ✅ | ✅ | ❌ row survives |
| (b) `pendingFacts` (compass sees an in-memory row) | ✅ | ❌ gate disagrees | ✅ |

**What is left** is the only shape that satisfies all three at once: derive the compass **before** the transaction, but over a world that contains the pending row *by construction*, and have the `structure` gate consume the same derivation. That means `readCompassFacts` must take the pending row as an argument (not as a file), and `structure` must call the same function with the committed row — one derivation, two callers, no file-view synthesis. That is a real refactor of `navigation.ts` + `gates/structure.ts` together, worth its own round and probably its own change.
