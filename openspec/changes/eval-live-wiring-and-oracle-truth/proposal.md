# Proposal: eval-live-wiring-and-oracle-truth

## Why

The `2026-12-27` live `organic` eval run (`deepseek/deepseek-v4.1-flash`, 7 slices x 3 repeats) passed only `2/21` (9.5%) with `0/7` `pass^3`. Transcript autopsy isolated five harness/fixture/oracle contradictions (Disease A) that corrupted the measurement before evaluating actual product/prompt quality:

1. Non-Lead eval sessions (`validator`, etc.) are bound via `POST /bizsim/session/enter` with `mode: 'view'`, causing `role-guard.ts` to deny `skill` and `write` as `BIZSIM_ROLE_WRITE_SCOPE`.
2. `organic-explain-runway-number` uses `template: "basis_calc_ready"` (`phase: 'basis'`, compass entry `basis`) while requiring `expectedSkills: ["simulate"]`.
3. `organic-h0-missing-horizon` tells Lead the plan is `"in the project folder"` (inducing outside-case reads) and sets `expectedWrites: []`, contradicting `intake/SKILL.md` Step 3 (`frame/GOAL.md` and `RUN.md`).
4. `extractCommandReadArgs` in `src/lib/trajectory-diagnose.ts` only skips standalone `>` / `>>`, misclassifying attached shell redirects (`2>/dev/null`, `2>&1`, `&>/dev/null`) as `outside-case-read`.
5. `writeBizSimWebPatch` leaves `harness-dev-context` enabled (leaking the `vendor/dsh/` checkout path into Turn 1) and defaults live `timeoutMs` to `45_000` (cutting off 6/21 multi-step turns).

## 可观察断言

- 入口: `pnpm probe:eval -- --track organic --repeat 3`（含 `--self-check`）与 `diagnoseRun`（`packages/bizsim-pack/src/lib/trajectory-diagnose.ts`）
- 看到: 非 Lead 评估会话以 `cwd: runDir` 直接创建、可调用 `skill` 与 `write` 且 `validator` 仍拒读 `EXECUTE.md`；`system/message` 不再包含 `Current DeepSeek Harness implementation checkout`；默认 live `timeoutMs` 为 `180_000`；`organic-explain-runway-number` 处于 `simulated` 阶段；`organic-h0-missing-horizon` 与 `intake/SKILL.md` 第 3 步一致；`ls input/ 2>/dev/null` 与 `cat input/BP.md 2>&1` 不再误报 `outside-case-read`；真模型 `organic` 基线无 Disease-A 故障。
- 反例: 若非 Lead 仍走 `mode: 'view'`，`validator` 调用 `skill`/`write` 报 `BIZSIM_ROLE_WRITE_SCOPE`；若 `extractCommandReadArgs` 漏判粘连重定向，`ls input/ 2>/dev/null` 报 `outside-case-read`；若 `harness-dev-context` 未禁用，`--self-check` 或新回归测试检出 checkout 路径泄露。

## What Changes

- Update `probes/eval/run.ts`:
  - `runWebProfileTurn`: keep `workspaceId` + `bind` for `lead`; for non-Lead roles with `runDir`, call `session/create({ request: { cwd: runDir, ...(sessionId ? { sessionId } : {}), agentPreset: role } })` without calling `bindSessionToRun(..., 'view')`.
  - `writeBizSimWebPatch`: disable `harness-dev-context`.
  - Default live `timeoutMs`: raise from `45_000` to `180_000` (keeping replay smoke explicit at `30_000`).
  - `runDshReplaySmoke`: assert `harness-dev-context` checkout reminder is absent from `systemText`.
- Update `probes/eval/cases-organic/organic-explain-runway-number/case.json`: switch `template` to `simulated_pre_h2` and supply consistent `initialFiles` for `basis/BASIS.md`, `basis/basis.json`, and `scenarios/model.json`.
- Update `probes/eval/cases-organic/organic-h0-missing-horizon/case.json`: narrow prompt wording to `"in this case's input folder"` and align `expectedWrites` / `gold` with `intake/SKILL.md` Step 3 (`frame/GOAL.md`, `RUN.md`).
- Update `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`: skip attached/standalone output and fd-duplication redirects in `extractCommandReadArgs` while still extracting input redirects (`<file`, `0<file`).
- Add regression tests in `tests/checks/eval/` and `tests/lib/evidence/trajectory-diagnose.spec.ts`.
- 明确不做：不修改 `vendor/dsh/`；不修改 `probes/eval/fixtures.ts`、`probes/eval/oracle.ts` 或 `probes/eval/cases/`（保住 `PINNED_LEGACY_SHA`）；不修改 `presets/` 或 `SKILL.md`（留给 Wave 2）；不新增第 33 个 gate。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/evidence`: fix shell redirection handling in `outside-case-read` trajectory diagnosis and ensure standalone worker eval sessions run without read-only `view` lock or `harness-dev-context` leakage.

## Impact

- Owner files: `probes/eval/run.ts`, `probes/eval/cases-organic/organic-explain-runway-number/case.json`, `probes/eval/cases-organic/organic-h0-missing-horizon/case.json`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `tests/checks/eval/`, `tests/lib/evidence/trajectory-diagnose.spec.ts`.
- Compatibility: `PINNED_LEGACY_SHA` remains byte-identical; Lead `R-020` workspace-root binding stays unchanged; `vendor/dsh/` untouched.
- Acceptance: AC1–AC6 in `_backlog/issues/2026-12-28-eval-live-wiring-and-oracle-truth.md`.

## Decomposition

- source_issue: `2026-12-28-eval-live-wiring-and-oracle-truth`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: All five Disease-A defects belong to the single `run/evidence` evaluation & trajectory-diagnosis contract and must land together before taking a clean Wave-1 live organic baseline.
- not_split_because: Splitting would produce partially contaminated baselines across repeated live eval runs.
- landing_order: Wave 1 (this change) -> Wave 2 -> Wave 3 -> Wave 4

## Change Focus

- primary owner: `probes/eval/run.ts` + `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`
- seam: tooling
- bounded question: How do we make organic live eval and `outside-case-read` diagnosis report true product behavior without mutating `vendor/dsh/` or `PINNED_LEGACY_SHA`?
- adjacent contracts: `R-001`, `R-020`, `R-054`, `R-060`, `platform/host-runtime` (`role-guard.ts` worker isolation)
- evidence seam: `tests/checks/eval/eval-runner.test.ts`, `tests/checks/eval/eval-self-check.test.ts`, `tests/lib/evidence/trajectory-diagnose.spec.ts`, live `pnpm probe:eval -- --track organic`
- not in scope: `presets/`, `SKILL.md`, `vendor/dsh/`, `probes/eval/fixtures.ts`, `probes/eval/oracle.ts`, `probes/eval/cases/`, `shell.ts`, `egress.ts`
- triggered policies: `openspec/policies/agent-eval-and-harness.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/run/evidence/spec.md`
- discovery entry: `pnpm probe:eval -- --track organic --repeat 3`
- earliest capture layer: `tests/checks/eval/` and `tests/lib/evidence/trajectory-diagnose.spec.ts`
