# Proposal: new-file-coverage-cap-and-dual-track-conformance

## Why

`_backlog/research/2026-12-05-post-ux-escape-autopsy/post-ux-escape-autopsy.md` exposed four verification blindspots that allowed high-severity defects to slip past 23 green gates:

1. `checks/quality/baseline-guard.mjs` only blocks relaxing `maxUncovered` on existing `coverage-baseline.json` entries, letting newly added files (`ingest-pdf.mjs:108`, `ingest.mjs:57`, `ingest-ooxml.mjs:21`, `intake-actions.mjs:29`) introduce 200+ uncovered lines unchallenged.
2. Six P1 bugs (`BUG-497`, `BUG-512`, `BUG-513`, `BUG-543`, `BUG-544`, `BUG-545`) stemmed from `scaffold/templates/run/**` and `presets/{lead,validator}/skills/*/SKILL.md` drifting from live `src/lib/gates/` rules, while every gate unit test used hand-written valid fixtures.
3. `probes/e2e/consistency.mjs` hardcoded three `if (phase === ...)` completeness branches instead of deriving due HITL checkpoints from `DECISION_PHASES` × `DECISION_OPTIONS` × `decisionRejection`, allowing same-family `BUG-533` to slip past within 48 hours.
4. Five high-churn hotspot files (`src/cockpit/projection.mjs`, `src/client/surfaces/intake-actions.mjs`, `src/client/surfaces/decision-studio.mjs`, `src/client/surfaces/tool-views.mjs`, `src/lib/ingest-pdf.mjs`) have zero mutants in `checks/mutants/run.mjs`.

## 可观察断言

- 入口: `pnpm verify:fast`, `pnpm test:checks`, `pnpm test:spec`, `pnpm test:mutants`
- 看到: `baseline-guard` caps brand-new coverage entries (`host <= 8`, `client <= 12`), shipped run templates & `SKILL.md` pass real `runGate(...)` conformance, `consistency.mjs::oracleProblems` derives pending HITL completeness from `decisions.mjs`, and `checks/mutants/run.mjs` kills 59/59 mutants (`M1..M59`).
- 反例: Adding a new host file with `maxUncovered: 9` or client file with `maxUncovered: 13` turns `baseline-guard` red; deleting a required section/column from an instantiated template turns real `runGate` red; hiding any writer-due HITL turns `oracleProblems` red; each of `M55..M59` turns its public `.spec.mjs` suite red.

## What Changes

- Enforce `NEW_FILE_MAX_UNCOVERED = { host: 8, client: 12 }` in `checks/quality/baseline-guard.mjs` for newly added `coverage-baseline.json` entries (overrideable only via explicit `BSIM_ALLOW_BASELINE_RELAX`) and add positive/negative tests in `tests/checks/gates/baseline-guard.test.mjs`.
- Add executable template & skill gate conformance tests (`template-skill-gate-conformance.spec.mjs` under `tests/contracts/`) instantiating shipped `packages/bizsim-pack/scaffold/templates/run/**` templates through real `runGate(...)` with negative controls, and verifying `presets/{lead,validator}/skills/*/SKILL.md` required columns, paths, and order against live gate contracts.
- Upgrade `probes/e2e/consistency.mjs::oracleProblems` to derive pending HITL completeness from `DECISION_PHASES`, `DECISION_OPTIONS`, and `decisionRejection`, with expanded known-bad negative tests in `tests/lib/cockpit/consistency-oracle.spec.mjs`.
- Add 5 hotspot mutants (`M55..M59`) in `checks/mutants/run.mjs` targeting `src/cockpit/projection.mjs`, `src/client/surfaces/intake-actions.mjs`, `src/client/surfaces/decision-studio.mjs`, `src/client/surfaces/tool-views.mjs`, and `src/lib/ingest-pdf.mjs` against public `.spec.mjs` suites, and refresh `checks/mutants/baseline.json`, `checks/test/suite-census.json`, and `tests/contracts/README.md`.
- 明确不做：不修改 `packages/bizsim-pack/src/**` 运行时产品行为，不回溯修改历史文件的 `coverage-baseline.json` 阈值，不修改 `vendor/dsh/`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `checks/quality/baseline-guard.mjs`, `tests/checks/gates/baseline-guard.test.mjs`, `tests/contracts/`, `tests/contracts/README.md`, `probes/e2e/consistency.mjs`, `tests/lib/cockpit/consistency-oracle.spec.mjs`, `checks/mutants/run.mjs`, `checks/mutants/baseline.json`, `checks/test/suite-census.json`
- Compatibility: No product/pack runtime changes; existing `coverage-baseline.json` entries are unaffected; `pnpm test:mutants` expands from 54 to 59 mutants.
- Acceptance: `pnpm test:checks`, `pnpm test:spec`, `pnpm test:mutants --record-baseline`, `pnpm verify:fast`, `pnpm openspec:check`.

## Decomposition

- source_issue: `2026-12-05-new-file-coverage-cap-and-dual-track-conformance`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: All changes are `skip_specs: true` quality gates, conformance specs, oracle completeness, and mutants closing one cohesive dual-track & new-file coverage blindspot.
- not_split_because: New-file coverage caps, template/skill gate conformance, writer-derived oracle completeness, and 5 hotspot mutants share zero product behavior deltas and settle cleanly together.
- landing_order: 1. new-file-coverage-cap-and-dual-track-conformance

## Change Focus

- primary owner: `checks/quality/baseline-guard.mjs`, `probes/e2e/consistency.mjs`, `checks/mutants/run.mjs`, `tests/contracts/`
- seam: gate
- bounded question: How do we cap new-file uncovered-line debt, prove shipped templates/skills against real `runGate(...)`, derive oracle HITL completeness from `decisions.mjs`, and kill regressions in 5 zero-mutant hotspot files?
- adjacent contracts: `CHARTER.md` §11, `openspec/rejected/repo.md` (`R-052`, `R-053`), `openspec/rejected/agent.md` (`R-018`)
- evidence seam: `tests/checks/gates/baseline-guard.test.mjs`, in-process contract `.spec.mjs` running real `runGate(...)`, `tests/lib/cockpit/consistency-oracle.spec.mjs`, and `checks/mutants/run.mjs` (`M55..M59`)
- not in scope: Changing product runtime code under `packages/bizsim-pack/src/**` or altering historical coverage baseline thresholds.
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/quality/baseline-guard.mjs` + `probes/e2e/consistency.mjs` + `checks/mutants/run.mjs` + `tests/contracts/`
- discovery entry: `AGENTS.md` -> `docs/engineering/testing.md`
- earliest capture layer: `pnpm verify:fast` (`baseline-guard`) + `pnpm test:spec` (template/skill & oracle specs) + `pnpm test:mutants` (pre-push/CI)
