# Tasks

## 1. Spec deltas & RED tests

- [x] 1.1 Scaffold `lead-deep-typed-tools-zero-bash-loop` (`2/2` of Issue 3) with `platform/host-runtime` and `agent/orchestration` spec deltas, `Guard Decision Table`, and `T-037` plan.
- [x] 1.2 Add RED tests in `tests/lib/host/host-typed-tools.spec.ts` (role/viewer/empty-workspace matrix, `BUG-771` refusal, path containment, `BIZSIM_HOST_TOOL_READONLY` + retry-breaker, and offline zero-`bash` full-lifecycle test), `tests/lib/evidence/trajectory-diagnose.spec.ts`, and `tests/checks/eval/eval-oracle.test.ts`; observe RED before implementing.

## 2. Implementation, carriers & trigger

- [x] 2.1 Implement `packages/bizsim-pack/src/host/deep-tools.ts` (`bizsim_case`, `bizsim_project`, `bizsim_transition`, `shell: false` `execFile` delegation, strict `decode.ts` validation, path containment, `BUG-771` refusal) and wire into `typed-tools.ts` and `role-guard.ts`.
- [x] 2.2 Wire `tool-trace-rules.ts`, `trajectory-diagnose.ts`, and `probes/eval/oracle.ts` for deep-tool paths, `bizsim_transition(publish)`, and `bizsim_check`; preserve mutant anchors `M50`/`M53`/`M70`-`M75`/`M83`.
- [x] 2.3 Update `presets/lead/preset.patch.yml` (within `totals.patchBytes <= 16500` B, keeping `tool-bash`), `docs/architecture/roles-and-pev.md`, `packages/bizsim-pack/src/README.md`, contract tests (`carrier-consistency.spec.ts`, `doc-contract.spec.ts`), `openspec/triggers.md` (`T-037`), and Issue 3 AC2–AC6; run `pnpm build:pack`, `pnpm surface:record`, and `pnpm catalog:gen`.

## 3. Sighting, review & closeout

- [x] 3.1 Run targeted suites, `probe:eval -- --self-check` (legacy + organic), `openspec:check`, and dual-axis fresh-context subagent review (fixing any blocking findings).
- [x] 3.2 Run `env -u CI BSIM_TEST_WORKERS=2 pnpm verify:closeout`, commit Change 5, run curated `test:mutants` (`M50`/`M53`/`M70`-`M75`/`M83`), archive closing Issue 3, update post-archive `docs/reference/spec-trace.md` + 3 moved-card links, and commit archive.

## Delivery Record

- 外部行为: 新增 3 个 Lead 专属深 typed host tools（`bizsim_case`, `bizsim_project`, `bizsim_transition`），通过 `execFile(..., { shell: false })` 委派规范 `bsim` CLI（`R-019` 单写者、`R-003` 零新依赖），与现有 4 工具组成 7 工具闭集；更新观测/熔断/oracle 识别与 Lead 指引；在 `openspec/triggers.md` 登记 `T-037`；离线确定性证明零 `bash` 跑通全生命周期。
- 影响面: `packages/bizsim-pack/src/host/deep-tools.ts`, `packages/bizsim-pack/src/host/typed-tools.ts`, `packages/bizsim-pack/src/hitl/role-guard.ts`, `packages/bizsim-pack/src/lib/tool-trace-rules.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/presets/lead/preset.patch.yml`, `probes/eval/oracle.ts`, `docs/architecture/roles-and-pev.md`, `docs/reference/extension-catalog.generated.md`, `snapshots/surface/assembled.json`, `snapshots/session/lead-short/system-prompt.expected.md`, `snapshots/session/lead-short/tool-schemas.expected.json`, `openspec/triggers.md`, `tests/lib/host/host-typed-tools.spec.ts`, `tests/lib/host/host-reanchor-and-breaker.spec.ts`, `tests/lib/evidence/trajectory-diagnose.spec.ts`, `tests/checks/eval/eval-oracle.test.ts`, `tests/checks/eval/eval-organic-and-explain.test.ts`, `tests/contracts/carrier-consistency.spec.ts`, `tests/contracts/doc-contract.spec.ts`, `_backlog/issues/2026-12-29-round4-lead-deep-typed-tools.md`
- 验收面: L0, L2
- 证据等级: deterministic test
- 失败类: role-isolation-leak / shell-injection / state-dual-writer / human-approval-bypass / byte-ceiling-overflow / oracle-blind-spot
- 选层理由: 改动面横跨 `src/host/` 工具注册与守卫、`src/hitl/role-guard.ts`、`presets/lead/`、观测与 oracle，最小真实可观察层是真实 Cordis + DSH `ToolsService` + `Agent` 宿主单测、合同测试、`probe:eval --self-check`、与 `pack` 全量 `verify:closeout` + 定向突变测试。
- 台阶: 2
- 实际跑了什么: `env -u CI pnpm build:pack && env -u CI pnpm surface:record && env -u CI pnpm catalog:gen` (`lead.patchBytes=5820/6200`, `totals.patchBytes=16436/16500`, `totals.skillCatalogBytes=1853/2200`); `env -u CI pnpm test:evidence` (8/8 files, 25/25); `env -u CI pnpm probe:eval -- --self-check` (PASS, legacy 29 slices, `evalSetSha=ff12a22f5467`); `env -u CI pnpm probe:eval -- --track organic --self-check` (PASS, organic 7 slices, `evalSetSha=898e6a6385a2`); `env -u CI pnpm openspec:check` (PASS); `env -u CI BSIM_TEST_WORKERS=2 pnpm verify:closeout` (`verify --strict-warnings` 32/32 + `test` 400/400 files, 3,827/3,827 passed: checks=125 spec=197 e2e=77 entry=1); `env -u CI pnpm test:page` (PASS)
- 证据坐标: `tests/lib/host/host-typed-tools.spec.ts`, `tests/lib/evidence/trajectory-diagnose.spec.ts`, `tests/checks/eval/eval-oracle.test.ts`, `openspec/triggers.md`
- 先红检查: `eval-oracle.test.ts` failed RED (`publishDenied.triggered`: `false !== true`); `host-typed-tools.spec.ts` failed RED (`typeof readonlyTable.bizsim_case === 'undefined'` and `unknown tool "bizsim_case"`); `trajectory-diagnose.spec.ts` failed RED (`outside-case-read` for `bizsim_case` returned `false`)
- 未执行的检查: `live credentialed model eval (pnpm probe:eval -- --track organic --repeat 3): BLOCKED — DEEPSEEK_API_KEY / DSH_API_KEY unset (R-054); Track 3b tool-bash removal remains gated behind T-037`
- 删除项: replaced the old inner-loop-only Lead preset wording on line 32; no bash simulator code deleted yet because Track 3b is gated behind `T-037` and credentialed live eval (`R-054`)

## Deviation Register

- `tests/checks/eval/eval-organic-and-explain.test.ts`: `PINNED_LEGACY_SHA` advanced from `84ffbc3ae624...` to `ff12a22f5467...` because `computeEvalSetSha()` hashes `probes/eval/oracle.ts` (updated per Issue 3 AC4), matching commit `a62db0a47c`; all 29 legacy slice files under `probes/eval/cases/` remain byte-identical.
