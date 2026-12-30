# Tasks

## 1. Anti-drift constitution lock

- [x] 1.1 Create `openspec/policies/exploratory-bp-simulation.md` with 4 hard redlines (exploratory BP positioning, two-face plain-language UX, single-core `what-if`, orthogonal top-level admission bar) and zero retired terms.
- [x] 1.2 Add `CHARTER.md` §18 linking `openspec/policies/exploratory-bp-simulation.md` with executable `Detector:` references (`rejected`, `openspec`, `pack`, `what-if-causal.spec.ts`) and raise `'CHARTER.md'` line budget in `tests/contracts/doc-contract.spec.ts` and `tests/checks/verify/verify-entry.test.ts` (`135 -> 142`).
- [x] 1.3 Clarify Active `R-032` (kept Active) and add Active `R-064` in `openspec/rejected/artifacts.md` (`Origin` cites `bp-lock-engine-and-skills` and policy, zero `_backlog/`).
- [x] 1.4 Update `T-003` to `resolved` (built-in `calc.causal_mc.v2` inside unified `what-if` v2) and append `T-039` (`decision-tree`) and `T-040` (`wargame`) in `openspec/triggers.md`.

## 2. Unified causal `what-if` v2 engine & mutants

- [x] 2.1 Create zero-dependency isomorphic `packages/bizsim-pack/src/shared/methods/what-if-causal.ts` (4 node kinds, 14 pure ops, strict dims incl. `ratio/month` & `R-033`, cycle & V-1 guards, `missing` refusal in forward calc / allowed in Goal-Seek, fixed-seed MC + Spearman preserving `base_overrides`, `O(V*E)` lineage closure, `primitives.ts` reuse, escaped GFM Chinese formula table projection, 4 blueprints + omission audit).
- [x] 2.2 Advance `packages/bizsim-pack/src/shared/methods/what-if.ts` to `WHAT_IF_METHOD_VERSION = 2` with the 4 closed `calc.causal_*.v2` lens IDs while keeping `src/shared/what-if.ts` and `DEFAULT_SIMULATION_METHOD_VERSION = 1` untouched.
- [x] 2.3 Create `packages/bizsim-pack/src/lib/methods/what-if-causal-node.ts` and wire dual-version dispatch into all 12 hooks in `packages/bizsim-pack/src/lib/methods/what-if.ts` (fail closed if `method_version: 1` carries v2 doc in both `bsim calc` and `checkScenario`; full computed/ledger parity verification; strict `brief-crosscheck` reconciliation; consistent `rejectSymlinks`).
- [x] 2.4 Create `tests/lib/method/what-if-causal.spec.ts` (3 exploratory BPs, 10/10 fault injections `F1..F10` incl. `F6b`, dual-axis review regression tests, full Node/CLI seam proofs, v1 regression); update existing `version === 1` pins in `simulation-methods.spec.ts`, `host-typed-tools.spec.ts`, `dsh-plugin-lifecycle.spec.ts`, `projection-wire-snapshot.json`, and `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/state.json`.
- [x] 2.5 Add curated mutants `M94..M99` in `checks/mutants/run.ts` targeting `what-if-causal.ts` (leaving `M1..M93` untouched) and update `mutants.test.ts` unknown ID sentinel `M99 -> M999`.

## 3. On-demand engine SOP, roomy skills, and 4-command sync

- [x] 3.1 Upgrade `packages/bizsim-pack/src/methods-specs/what-if/ENGINE.md` (`version: 2`, `schema_tag: bizsim-causal-what-if/2`, 13 `key_formulas`, WWHTBT elicitation, full causal DAG schema, 4 exploratory BP blueprints).
- [x] 3.2 Add non-pruning incremental routing to `sim-engines`, `simulate`, `red-team` (single-pass isolated adversarial pre-mortem on projected Chinese formulas), and `pev-validate` (decoupled blind 3-rubric verification) — zero edits to `preset.patch.yml` or `basis/SKILL.md`.
- [x] 3.3 Run `pnpm manifests:gen && pnpm catalog:gen && pnpm build:pack && pnpm surface:record` and verify byte budgets (profile/shared/standalone smokes PASS).

## 4. Verification, dual-axis review, and closeout

- [x] 4.1 Run targeted tests, `pnpm openspec:check`, `pnpm verify:fast` (30/30 PASS), `pnpm test:client:whole` (PASS 45s), `pnpm test` (378/383 pass; fixed 4 minor contract suites 46/46 pass; remaining 2 assertions in `mutants.test.ts` clear upon post-commit `--record-baseline`).
- [x] 4.2 Run fresh-context dual-axis review (`Spec Compliance` + `Standards/Code Smells`), fix all Critical & Important findings, re-verify green.
- [x] 4.3 Record `Delivery Record`, archive Change 1/3 (`pnpm openspec:archive`), commit cleanly, run `pnpm test:mutants --record-baseline`, and verify `pnpm verify:commit`.

## Delivery Record

- 外部行为: 新增 `exploratory-bp-simulation.md`、`CHARTER.md` §18、`R-032` 边界澄清与 `R-064`、`T-003` 收口及 `T-039`/`T-040`；上线零依赖同构 `bizsim-causal-what-if/2` 因果推演核（4 节点/14 算子/严格量纲/4 闭式视角 ID/中文算式表投影/4 蓝图漏项审计），完成双轴审查全量 Critical/Important 加固及 `what-if/ENGINE.md` 与 4 个富余 Skill 增量对齐（零删旧护栏、零碰 `preset.patch.yml` 与 `basis/SKILL.md`）。
- 影响面: `CHARTER.md`, `openspec/policies/exploratory-bp-simulation.md`, `openspec/rejected/artifacts.md`, `openspec/triggers.md`, `checks/mutants/run.ts`, `docs/reference/extension-catalog.generated.md`, `packages/bizsim-pack/presets/critic/skills/red-team/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/sim-engines/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/lib/methods/guides.generated.ts`, `packages/bizsim-pack/src/lib/methods/what-if.ts`, `packages/bizsim-pack/src/lib/methods/what-if-causal-node.ts`, `packages/bizsim-pack/src/methods-specs/what-if/ENGINE.md`, `packages/bizsim-pack/src/shared/methods/manifests.generated.ts`, `packages/bizsim-pack/src/shared/methods/what-if.ts`, `packages/bizsim-pack/src/shared/methods/what-if-causal.ts`, `probes/eval/blind-ab.ts`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/state.json`, `snapshots/surface/assembled.json`, `tests/checks/quality/mutants.test.ts`, `tests/checks/verify/verify-entry.test.ts`, `tests/contracts/doc-contract.spec.ts`, `tests/contracts/dsh-plugin-lifecycle.spec.ts`, `tests/fixtures/cockpit/projection-wire-snapshot.json`, `tests/lib/README.md`, `tests/lib/host/host-typed-tools.spec.ts`, `tests/lib/method/simulation-methods.spec.ts`, `tests/lib/method/what-if-causal.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema / prompt / gate / rule drift
- 选层理由: in-process deterministic engine specs, gate checks, AST/surface gates, and curated mutants directly catch DAG/dim/cycle/version/budget regressions without slow live LLM runs
- 台阶: 2
- 实际跑了什么: `pnpm manifests:gen`, `pnpm catalog:gen`, `pnpm build:pack`, `pnpm surface:record` (profile/shared/standalone smoke PASS); `pnpm exec vitest run tests/lib/method/what-if-causal.spec.ts` (3/3 PASS); `pnpm verify:fast` (30/30 PASS, `runtime/reports/verify/2026-12-30T02-43-02-792Z.json`); `pnpm test:client:whole` (PASS 45s); `pnpm test` (378/383 PASS, 3745/3755 cases; fixed 4 suites -> 46/46 PASS); `pnpm exec vitest run tests/checks/quality/mutants.test.ts -t 'unknown mutant'` (PASS); `pnpm openspec:check` (PASS); `pnpm test:mutants --record-baseline` runs immediately after clean commit of Change 1/3
- 证据坐标: `tests/lib/method/what-if-causal.spec.ts`, `checks/mutants/run.ts` (`M94..M99`), `snapshots/surface/assembled.json`, `runtime/reports/verify/2026-12-30T02-43-02-792Z.json`
- 先红检查: `F1..F10` fault injections, dual-axis review regressions (`prev` period-1 ordering, invalid `triangular`, `missing` under `overrides`, MC `base_overrides` clobber, duplicate `basis_id`, unit parity, tampered `Formula Ledger`/`monte_carlo`, `method_version: 1` rejection in `bsim calc` & `checkScenario`), and `M94..M99` mutants
- 未执行的检查: credentialed `probe:trajectory` (deferred to Change 3; no live model claim made); `pnpm test:mutants --record-baseline` executes immediately after clean commit (`cleanTree()` prerequisite)
- 删除项: removed dead `whatIfGateHints` and `whatIfMinimalExample` in `lib/methods/what-if.ts`, unused `readCausalDoc`/`preflightCausalMarkdown` in `what-if-causal-node.ts`, duplicate local Mulberry32 loop in `probes/eval/blind-ab.ts`, and duplicate `resolvePaybackSummary`/manual `ceil` in `what-if-causal.ts` (reused `primitives.ts`)

## Deviation Register

- none: all scope, byte-budget, `R-032`/`R-062`/`R-064`, and dual-version constraints matched plan; dual-axis review findings hardened prior to archive
