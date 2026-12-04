# Tasks

## 1. New-file coverage cap in baseline-guard

- [ ] 1.1 Export `NEW_FILE_MAX_UNCOVERED = { host: 8, client: 12 }` in `checks/quality/baseline-guard.mjs` and enforce it for newly added `!baseFiles[file]` entries in `checkCoverageRelaxation` (overrideable via `BSIM_ALLOW_BASELINE_RELAX`).
- [ ] 1.2 Add unit tests in `tests/checks/gates/baseline-guard.test.mjs` covering host=9 rejection, client=13 rejection, host=8/client=12 pass, and explicit `allowRelax` pass.

## 2. Executable template & skill gate conformance

- [ ] 2.1 Add `template-skill-gate-conformance.spec.mjs` under `tests/contracts/` instantiating shipped `packages/bizsim-pack/scaffold/templates/run/**` templates into a real run and verifying them against real `runGate(...)` (plus negative controls removing required sections/columns), and cross-checking `presets/{lead,validator}/skills/*/SKILL.md` required columns/paths/order against real gate contracts.
- [ ] 2.2 Update `tests/contracts/README.md` with the new spec count and table entry.

## 3. Writer-derived completeness in consistency oracle

- [ ] 3.1 Upgrade `probes/e2e/consistency.mjs::oracleProblems` to derive pending HITL completeness from `DECISION_PHASES`, `DECISION_OPTIONS`, and `decisionRejection`.
- [ ] 3.2 Expand `tests/lib/cockpit/consistency-oracle.spec.mjs` with known-bad negative tests across `intake`, `basis`, `reviewed`, `candidate_selection=build_alternatives`, and `candidate_disposition`.

## 4. Hotspot mutants and census sync

- [ ] 4.1 Add `M55..M59` to `checks/mutants/run.mjs` covering `projection.mjs`, `intake-actions.mjs`, `decision-studio.mjs`, `tool-views.mjs`, and `ingest-pdf.mjs` against public `.spec.mjs` suites.
- [ ] 4.2 Run `pnpm test:census`, verify all targeted tests + `pnpm test:checks` + `pnpm verify:fast`, commit cleanly, and run `pnpm test:mutants --record-baseline` (59/59 killed).

## 5. Sighting

- [ ] 5.1 Real entry: run targeted suites, `pnpm test:checks`, `pnpm test:mutants --record-baseline` (59/59), `pnpm verify:fast`, and `pnpm openspec:check`.
- [ ] 5.2 Falsifier: verify red on host=9 / client=13 new-file coverage, red on truncated template sections/columns, red on hidden due HITLs across all checkpoint types, and 59/59 KILLED on `checks/mutants/run.mjs`.

## Delivery Record

- 外部行为: Planned process-only quality governance & test hardening (new-file coverage cap, executable template/skill gate conformance, writer-derived consistency oracle, and 5 hotspot mutants M55..M59); no runtime product delta.
- 影响面: `checks/quality/baseline-guard.mjs`, `tests/checks/gates/baseline-guard.test.mjs`, `tests/contracts/README.md`, `probes/e2e/consistency.mjs`, `tests/lib/cockpit/consistency-oracle.spec.mjs`, `checks/mutants/run.mjs`, `checks/mutants/baseline.json`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: Uncapped new-file coverage debt, template/SKILL drift vs live `runGate`, incomplete hardcoded consistency oracle, 0-mutant coverage gaps in hotspot modules
- 选层理由: Enforce new-file coverage caps in `baseline-guard`, prove real templates/skills through real `runGate(...)`, derive oracle completeness from single-owner `decisions.mjs`, and prove hotspot test effectiveness via real mutants.
- 台阶: 4
- 实际跑了什么: Opened change; verification commands run on landing (`pnpm test:checks`, `pnpm test:spec`, `pnpm test:mutants --record-baseline`, `pnpm verify:fast`, `pnpm openspec:check`).
- 证据坐标: `tests/checks/gates/baseline-guard.test.mjs`, `tests/lib/cockpit/consistency-oracle.spec.mjs`, `checks/mutants/baseline.json`
- 先红检查: Planned negative controls for host=9/client=13 new-file cap, deleted template required sections/columns, hidden writer-due HITLs, and M55..M59 kills.
- 未执行的检查: Landing verification not yet run (change just opened).

## Deviation Register

- none
