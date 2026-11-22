# Proposal: derived-fact-guards

## Why

Two live carriers state a derived fact as a hand copy, and nothing compares the
copy with its source:

- `tests/contracts/README.md` opens with "**Thirty-one** `.spec.mjs` suites" while
  the directory holds 33
  ([BUG-210](../../../_backlog/bugs/BUG-210-contracts-readme-suite-count.md));
- `openspec/specs/run-gates/spec.md` says "New runs SHALL use the current
  `run_schema_version` (**v10**)" while `RUN_SCHEMA_VERSION` is 11 and `bsim init`
  writes 11 ([BUG-212](../../../_backlog/bugs/BUG-212-spec-current-schema-v10.md)).

Each drift was invisible to every gate: the README table is guarded but its count
is not, and no check compares a spec's "current" version with the code constant.

## 可观察断言

- 入口: `tests/contracts/README.md` and `openspec/specs/*/spec.md`; the two
  contract suites.
- 看到: the README's number equals the spec-suite count on disk, and every
  "current `run_schema_version` (vN)" in a spec equals `RUN_SCHEMA_VERSION`.
- 反例: set the README back to `Thirty-one`, or the spec to `(v10)`; the matching
  regression goes red naming the file and both numbers.

## What Changes

- `tests/contracts/doc-structure.spec.mjs` asserts the README's count against the
  directory; the README says thirty-three.
- `tests/contracts/spec-trace.spec.mjs` asserts every spec's current-schema claim
  against `RUN_SCHEMA_VERSION`; the run-gates sentence says v11.
- The `run-gates` brief requirement's sentence is corrected (the v10 scenarios
  stay: v10 remains a supported version).
- 明确不做：no product change (`RUN_SCHEMA_VERSION` stays 11), no new spec
  requirement beyond the corrected sentence, no rewrite of the v10 scenarios.

## Capabilities

### New Capabilities

- none: no capability is added; the change adds two detectors.

### Modified Capabilities

- `run-gates`: the brief requirement names v11 as the current schema.

## Impact

- Owner files: `tests/contracts/README.md`, `openspec/specs/run-gates/spec.md`,
  `tests/contracts/doc-structure.spec.mjs`, `tests/contracts/spec-trace.spec.mjs`,
  `docs/spec-trace.md`, `checks/test/suite-census.json`,
  `checks/release/artifact-manifest.json`, `_dist/安装手册.md`.
- Compatibility: no behavior change; v10 and v11 both stay supported.
- Acceptance: both regressions red then green; a future drift fails without
  editing a list.

## Decomposition

- source_issue: `BUG-210-contracts-readme-suite-count`
- change_count: 1
- this_change: none
- carried_issues: `BUG-212-spec-current-schema-v10`
- why_this_many: one rule: a hand-copied derived fact must be guarded by an
  assertion against its source.
- not_split_because: both are the same defect (a copy with no detector) in two
  carriers; the fix is two guards, not two behaviors.
- landing_order: 1/1.

## Change Focus

- primary owner: the two contract suites (the detectors)
- seam: gate
- bounded question: which derived facts are hand copies, and what compares them?
- adjacent contracts: the doc-maps table (already guarded), `RUN_SCHEMA_VERSION`,
  the v10/v11 support range.
- evidence seam: the two contract suites plus the corrected carriers.
- not in scope: other documentation counts (swept, none found).
- triggered policies: `CHARTER.md` (one fact, one owner)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: the two contract suites
- discovery entry: `pnpm test:contracts` / the two suites
- earliest capture layer: the detector
