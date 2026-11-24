# Proposal: table-integrity

## Why

- `BUG-261`: `checkBasis` validated the Markdown rows and the `basis.json` items separately and reconciled them by id set only. Two views could declare different `role`/`materiality`/`status`/`frame_ref` for the same `B-*` and both pass, while each consumer read its own view.
- `BUG-266`: `frame.mjs checkTable` and `sources.mjs checkCoverage` validated each row and never remembered the id, unlike every sibling register (`basis`, `sources`, `assessment`). A duplicated `FC-*`/`SM-*`/`DP-*` or coverage `item` passed.
- Shared contract: a table's declared identity is unique within its table, and one ledger's two views must agree on the fields it declares twice.

## 可观察断言

- 入口: `bsim check <run> --gate basis|frame|sources`
- 看到: `basis.json` 与 `## Basis Items` 对同一 `B-*` 的声明字段不一致时报 `B-001 basis.json role "market_fact" != Basis Items "bp_number"`；`frame/GOAL.md` 或 `## Coverage` 出现重复 id 时报 `<heading> row FC-1 is duplicated` / `coverage pricing is duplicated`；两视图一致、id 唯一的正常案例继续 PASS。
- 反例: 若回退字段联结或去重 `Set`，两个回归立即变红。

## What Changes

- `packages/bizsim-pack/src/lib/gates/basis.mjs`: collect both views by id and compare the eight declared fields, one error per mismatch.
- `packages/bizsim-pack/src/lib/gates/frame.mjs` / `sources.mjs`: remember the id per table and fail a repeat.
- `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/gates/frame-binding.spec.mjs`: one permanent regression per card.
- 明确不做：不比较 `value`/`unit`（Markdown 常与 JSON 不同形）、不改 id 集合对账与 `## Coverage` 路由规则。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `simulation-basis`: one ledger's two views agree on the declared fields; a table's ids are unique.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gates/basis.mjs`, `packages/bizsim-pack/src/lib/gates/frame.mjs`, `packages/bizsim-pack/src/lib/gates/sources.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/gates/frame-binding.spec.mjs`
- Compatibility: a consistent ledger and unique ids keep their verdict.
- Acceptance: the gate suites, `backlog:prove-red` for both cards, `verify:fast`.

## Decomposition

- source_issue: `BUG-261-basis-twin-views-disagree`
- change_count: 1
- this_change: none
- carried_issues: `BUG-266-frame-coverage-duplicate-ids`
- why_this_many: one family: a table's declared content must be verified, not just its shape; 2 cards, one landing.
- not_split_because: both are "the gate validates cells but not the table's identity", and the fix is the same `Set`/join pattern in three gates.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/gates/basis.mjs`, `frame.mjs`, `sources.mjs`
- seam: gate
- bounded question: Does every table check uniqueness, and do the Basis views agree field by field?
- adjacent contracts: id-set reconciliation, coverage routing, digest.
- evidence seam: `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/gates/frame-binding.spec.mjs`
- not in scope: `value`/`unit` comparison, scaffold shapes.
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/gates/basis.mjs`
- discovery entry: `tests/lib/gates/artifact-gates.spec.mjs`
- earliest capture layer: `tests/lib/gates/artifact-gates.spec.mjs` (`spec`)
