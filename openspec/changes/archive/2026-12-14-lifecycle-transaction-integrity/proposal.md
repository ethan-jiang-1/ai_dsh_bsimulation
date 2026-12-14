# Proposal: lifecycle-transaction-integrity

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

Six defects share one contract: **a lifecycle mutation validates its preconditions against the target, commits its state, ledger, and audit as one transaction, and leaves exactly one audit row.** Each member broke one clause of that sentence.

- BUG-768 `bsim decide` appends the decision row before the state/compass commit, so a failed decide is still honored by the next `advance`.
- BUG-780 `advance` commits the phase (and the compass) and then fails its audit append, exiting 2 with the transition already applied and no way to retry to success.
- BUG-774 `publish` refuses a blocked/superseded run before `publishRun`, so the refusal leaves no `publish | FAIL` row.
- BUG-773 `bsim session` writes `state.json` without `assertAgentPack`, so a mismatched or unsupported case accepts a session link.
- BUG-779 `bsim research plan` rewrites `research/plan.json` on closed, published, blocked, and superseded cases.
- BUG-765 re-advancing a closed `candidates`-route `decision_review` is refused although the same-phase re-entry is the documented idempotent repair.

## 可观察断言

- 入口: `bsim decide`, `bsim advance`, `bsim publish`, `bsim session`, `bsim research plan` on a real case, including a case whose `logs/checks.md` cannot be written.
- 看到: a failed mutation leaves neither a ledger row nor a half-committed state; a committed transition always has its audit row; every refusal that ends a command appends exactly one `FAIL` row without changing status; every writer runs the same preconditions (agent pack, terminal status) before touching state or artifacts; and a same-phase re-entry is an idempotent repair.
- 反例: restoring each card's hunk makes its named case fail (see the per-card `## 红绿证据`).

## What Changes

- Every publish refusal writes its FAIL row (both branches); the session link's pack guard lives in the writer; a same-phase re-advance is an idempotent repair. The `decide`/`advance` single-commit skeleton is **not** in this landing — see the design status note.
- One pre-write guard for `session` and `research plan` (agent pack, terminal/blocked status).
- The publish refusal emits its audit row through the same helper as `publishRun`.
- The same-phase branch validates the target, not the current phase, for the review route.
- 明确不做：no new gate, no spec delta, no change to the audit row format.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`, `packages/bizsim-pack/scripts/bsim/commands/ledger.ts`, `packages/bizsim-pack/scripts/bsim/commands/research.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/decisions.ts`, and the test files under `tests/`.
- Compatibility: commands that used to half-apply now refuse; a case with an unwritable audit log refuses instead of reporting success.
- Acceptance: the six named regressions; `pnpm test` and `pnpm verify` green.

## Decomposition

- source_issue: `BUG-774-publish-refusal-no-audit`
- change_count: 1
- this_change: none
- carried_issues: `BUG-765-advance-closed-route`, `BUG-768-decide-partial-write`, `BUG-773-session-bypasses-pack-gate`, `BUG-779-research-plan-terminal-write`, `BUG-780-advance-audit-atomicity`
- why_this_many: (BUG-768 is carried but not claimed — see its deferral note) one contract — a lifecycle mutation validates its preconditions against the target, commits state/ledger/audit as one transaction, and leaves exactly one audit row.
- not_split_because: advance and decide are the two directions of the same commit, and the guards (pack/schema/terminal) plus the audit row are the same skeleton the three remaining cards share.
- landing_order: 4/4

## Change Focus

- primary owner: `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts` and `src/lib/ledger.ts` (the commit skeleton)
- seam: state
- bounded question: which mutation commits state before it can prove the commit will finish?
- adjacent contracts: `run/protocol` (phases, single state writer), `run/gates` (publish audit)
- evidence seam: the real CLI command handlers over a real case, including a fault-injected unwritable audit log
- not in scope: new gates, audit-row format, `vendor/dsh`
- triggered policies: `openspec/policies/human-decision-boundaries.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the command handlers' shared commit path
- discovery entry: `bsim decide`/`advance`/`publish`/`session`/`research plan`
- earliest capture layer: in-process CLI handler over a real case
