# Proposal: sources-ledger-bp-binding

## Why

- `BUG-253`: `checkLedger` in `packages/bizsim-pack/src/lib/gates/sources.mjs` validated each field of `basis/sources.json` in isolation — kind, sha256 shape, id uniqueness — but never read `state.bp_sha256` and never required `SRC-1` to exist as the BP source. A ledger could claim any BP fingerprint (or renumber the BP away to `SRC-2`) and still pass.
- `BUG-256`: the Markdown `## Sources` view only checked that cells were non-empty. `checkCoverage` next door validates its enums, so the gap is a Sources-view omission: an unknown `kind`/`readiness`/`sensitivity` — including a `secret` claim — passed while the JSON view stayed legal.
- Shared contract: the source ledger's two views declare the same closed values, and `SRC-1` is the BP whose fingerprint equals the run's frozen `state.bp_sha256`.

## 可观察断言

- 入口: `bsim check <run> --gate sources` (`runGate(runDir, 'sources')`)
- 看到: `basis/sources.json` 的 `SRC-1` 缺失、`kind` 非 `bp`、或 `sha256 !== state.bp_sha256` 时门禁失败并点名 `SRC-1`/`bp_sha256`；`BASIS.md ## Sources` 行的枚举外 `kind`/`readiness`/`sensitivity`（含 `secret`）失败并点名该行；两视图一致且合法时继续 PASS。
- 反例: 若回退 `checkBpBinding` 或 `## Sources` 的取值校验，`tests/lib/gates/sources.spec.mjs` 的两个回归立即变红。

## What Changes

- `packages/bizsim-pack/src/lib/gates/sources.mjs`: extract `checkSourceFields` (kind/readiness/sensitivity/sha256/secret) used by both views, add `checkBpBinding` (SRC-1 exists, kind `bp`, sha256 equals `state.bp_sha256`) inside `checkLedger`, and thread `state` into the ledger check.
- `tests/lib/gates/sources.spec.mjs`: one permanent regression per card.
- 明确不做：不改 `## Coverage` 的枚举、不改 `basis_refs`/D-ID 解析、不改 legacy 跳过语义。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `simulation-basis`: the source ledger's two views declare closed values, and `SRC-1` is bound to the run's frozen BP fingerprint.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gates/sources.mjs`, `tests/lib/gates/sources.spec.mjs`
- Compatibility: a ledger whose two views agree and whose `SRC-1` matches the frozen BP keeps passing; only drift and out-of-enum values change verdict.
- Acceptance: `node --test tests/lib/gates/sources.spec.mjs tests/lib/gates/artifact-gates.spec.mjs`, `backlog:prove-red` for `BUG-253` and `BUG-256`, `verify:fast`.

## Decomposition

- source_issue: `BUG-253-sources-src1-bp-provenance-unverified`
- change_count: 1
- this_change: none
- carried_issues: `BUG-256-sources-markdown-view-enums-unvalidated`
- why_this_many: one contract family: one source ledger, two views, one frozen BP fingerprint; 2 cards, one landing.
- not_split_because: both gaps are two halves of "every declared source value is checked against the ledger's own contract" in the same gate and the same two views.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/gates/sources.mjs`
- seam: gate
- bounded question: Does the sources gate bind `SRC-1` to `state.bp_sha256` and validate the Markdown view's declared values, while both views agreeing on legal values still passes?
- adjacent contracts: `checkCoverage`, `checkBasisRefs`, `state.bp_sha256` (`structure`/`record` gates), `readRunState`.
- evidence seam: `tests/lib/gates/sources.spec.mjs`
- not in scope: coverage enums, D-ID resolution, legacy semantics.
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/gates/sources.mjs`
- discovery entry: `tests/lib/gates/sources.spec.mjs`
- earliest capture layer: `tests/lib/gates/sources.spec.mjs` (`spec`)
