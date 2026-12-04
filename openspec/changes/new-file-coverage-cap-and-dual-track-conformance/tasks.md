# Tasks

## 1. New-file coverage cap in baseline-guard

- [x] 1.1 Exported `NEW_FILE_MAX_UNCOVERED = { host: 8, client: 12 }` in `checks/quality/baseline-guard.mjs` and enforced it for newly added `!Object.hasOwn(baseFiles, file)` entries in `checkCoverageRelaxation` (overrideable only via explicit `BSIM_ALLOW_BASELINE_RELAX`).
- [x] 1.2 Added unit tests in `tests/checks/gates/baseline-guard.test.mjs` covering host=8/client=12 pass, host=9/client=13 rejection, and explicit `allowRelax` pass (7/7 pass).

## 2. Executable template & skill gate conformance

- [x] 2.1 Added `tests/contracts/template-skill-gate-conformance.spec.mjs` instantiating shipped `packages/bizsim-pack/scaffold/templates/run/**` templates (`ASSESSMENT`, `panel/brief`, `panel/verdict.json`, `panel/PANEL`, `pev/a/*`, `CANDIDATE`, `candidates/PEV-C/*`, `FINAL`) through real `runGate(...)` (`assessment`, `brief`, `panel`, `pev`, `plan`, `final`, `structure`) with negative controls removing required sections/columns, plus cross-checking `presets/{lead,validator}/skills/*/SKILL.md` required columns, paths, and phase order against live gate exports (`BASIS_REQUIRED_COLUMNS`, `BASIS_SECTIONS`, `PLAN_TABLES`, `DECISION_OPTIONS`, `DECISION_PHASES`).
- [x] 2.2 Updated `tests/contracts/README.md` (`Forty-six` + table row) and extended the count word map in `tests/contracts/doc-structure.spec.mjs`.

## 3. Writer-derived completeness in consistency oracle

- [x] 3.1 Upgraded `probes/e2e/consistency.mjs::oracleProblems` with exported `expectedPendingHitl(runDir, state)` derived from `DECISION_PHASES`, `DECISION_OPTIONS`, and `decisionRejection`.
- [x] 3.2 Expanded `tests/lib/cockpit/consistency-oracle.spec.mjs` (6/6 pass) with known-bad negative tests across `intake`, `basis` (fresh vs stale `basis_digest`), `reviewed` (`finalize`, `candidates`, `build_alternatives`, `stop`), `candidates` (optional reconfirm boundary), and `validated` (`candidate_disposition`).

## 4. Hotspot mutants and census sync

- [x] 4.1 Added `M55..M59` to `checks/mutants/run.mjs` targeting `src/cockpit/projection.mjs`, `src/client/surfaces/intake-actions.mjs`, `src/client/surfaces/decision-studio.mjs`, `src/client/surfaces/tool-views.mjs`, and `src/lib/ingest-pdf.mjs` against public `.spec.mjs` suites.
- [x] 4.2 Ran `pnpm test:mutants --record-baseline` (59/59 killed, 0 survivors, `checks/mutants/baseline.json` refreshed) and `pnpm export-dist` (`checks/release/artifact-manifest.json` + `_dist/安装手册.md` refreshed).

## 5. Sighting

- [x] 5.1 Real entry: ran `pnpm test:mutants --record-baseline` (59/59 killed), `pnpm test:checks` (68/68 suites), `pnpm verify:fast` (21 gates, 0 warnings), and `pnpm openspec:check` (PASS).
- [x] 5.2 Falsifier: proved red on host=9 / client=13 new-file coverage, red on truncated template headings/columns/non-enum PEV Hook Results across 6 negative controls, and red on hidden writer-due HITLs across `intake`/`basis`/`reviewed`/`validated`.

## Delivery Record

- 外部行为: Enforced new-file coverage caps (`host <= 8`, `client <= 12`) in `baseline-guard`, added executable real-`runGate` template & `SKILL.md` conformance tests, upgraded `probes/e2e/consistency.mjs` to writer-derived HITL completeness over `DECISION_PHASES` x `DECISION_OPTIONS` x `decisionRejection`, and added 5 hotspot mutants `M55..M59`.
- 影响面: `checks/quality/baseline-guard.mjs`, `tests/checks/gates/baseline-guard.test.mjs`, `tests/contracts/template-skill-gate-conformance.spec.mjs`, `tests/contracts/README.md`, `tests/contracts/doc-structure.spec.mjs`, `probes/e2e/consistency.mjs`, `tests/lib/cockpit/consistency-oracle.spec.mjs`, `checks/mutants/run.mjs`, `checks/mutants/baseline.json`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: Uncapped new-file coverage debt, template/SKILL drift vs live `runGate`, incomplete hardcoded consistency oracle, 0-mutant coverage gaps in hotspot modules
- 选层理由: Enforce new-file coverage caps in `baseline-guard`, prove real templates/skills through real `runGate(...)`, derive oracle completeness from single-owner `decisions.mjs`, and prove hotspot test effectiveness via real mutants.
- 台阶: 4
- 实际跑了什么: `pnpm test:census`, `node --import ./checks/test/preload.mjs --test tests/contracts/doc-structure.spec.mjs tests/contracts/template-skill-gate-conformance.spec.mjs tests/lib/cockpit/consistency-oracle.spec.mjs tests/checks/gates/baseline-guard.test.mjs` (30/30 pass), `pnpm test:mutants --record-baseline` (59/59 killed), `pnpm export-dist`, `pnpm test:checks`, `pnpm verify:fast`, `pnpm openspec:check`.
- 证据坐标: `tests/checks/gates/baseline-guard.test.mjs`, `tests/contracts/template-skill-gate-conformance.spec.mjs`, `tests/lib/cockpit/consistency-oracle.spec.mjs`, `checks/mutants/run.mjs`, `checks/mutants/baseline.json`, `checks/release/artifact-manifest.json`
- 先红检查: Verified red on host=9/client=13 new-file cap, red on deleted template sections/columns and non-enum PEV Hook Results across 6 negative controls, red on hidden writer-due HITLs across `intake`/`basis`/`reviewed`/`validated`, and 59/59 KILLED on `checks/mutants/run.mjs` (`M55..M59` all killed).
- 未执行的检查: Full `pnpm verify --strict-warnings` and `pnpm test:coverage` run in final settlement after Issue 3 closes.

## Deviation Register

- Extended the count word map in `tests/contracts/doc-structure.spec.mjs` from `forty-five` to `fifty` so adding `template-skill-gate-conformance.spec.mjs` (46th `.spec.mjs` suite) validates cleanly.
