# Proposal: brief-readiness-attribution

## Why

A truncated `assessment/DECISION.json` is reported as a missing brief: readiness
says `missing:brief` with `why: "assessment/DECISION.json is not written"`, and
the Brief renders `简报还没准备好: 还缺 brief` even though the projection's
`errors[]` already names the JSON parse failure
([BUG-186](../../../_backlog/bugs/BUG-186-malformed-brief-reads-as-missing.md)).
The user is told to write a file that already exists.

## 可观察断言

- 入口: `briefStatus()` / `/bizsim/projection` on a run whose `assessment/DECISION.json` is truncated, then the Brief.
- 看到: readiness is `not_ready` with `completeness: unreadable:brief` and a `why` naming the parse failure; the Brief says the file cannot be read and shows that reason.
- 反例: remove the `briefError` branch in `readiness`; the new readiness test returns `missing:brief` and goes red.

## What Changes

- `readiness` accepts the read/parse error and returns `unreadable:brief`, not `missing:brief`.
- `briefStatus` passes the error; the projection already carries `errors[]`.
- One exported `briefNotReady` renders both Brief and Decision not-ready states from the same fact: unreadable shows the read failure, absent shows `missing: brief`.
- 明确不做：no 500, no legacy change, no field-level validation change, no new readiness state.

## Capabilities

### New Capabilities

- none: `cockpit` owns the projection and Brief.

### Modified Capabilities

- `cockpit`: an unreadable brief and an absent brief are different readiness facts; the Brief preserves the distinction.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/brief-readiness.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/index.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/lib/cockpit/brief-readiness.spec.mjs`, `tests/contracts/cockpit-documents.spec.mjs`, `checks/test/suite-census.json`.
- Compatibility: a genuinely absent brief still says `not written`; a legacy v8 run, a field-invalid brief, and any parse error stay non-500.
- Acceptance: host readiness test (deterministic) + client accepted-contract consistency; `prove-red` RED then GREEN for the host; J8 KNOWN→PASS is deferred, and the pre-fix report/png are symptom observations, not fix evidence.

## Decomposition

- source_issue: `BUG-186-malformed-brief-reads-as-missing`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one readiness distinction, two readers of it.
- not_split_because: the readiness fact and its renderer are one contract; neither half is useful alone.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `readiness` / `briefStatus` in `packages/bizsim-pack/src/lib/brief-readiness.mjs`
- seam: state
- bounded question: does a null brief mean absent or unreadable?
- adjacent contracts: half-written brief projection shape; legacy v8; field-level validation; Brief copy.
- evidence seam: `briefStatus` on a truncated DECISION.json; the client `briefNotReady` renderer.
- not in scope: the brief schema, the readiness state machine, or a new HTTP error.
- triggered policies: none: the cockpit contract is the change; no cross-cutting policy changes this fix

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `readiness`'s brief branch in `brief-readiness.mjs`
- discovery entry: `bsim` cockpit projection / Brief
- earliest capture layer: the readiness derivation
