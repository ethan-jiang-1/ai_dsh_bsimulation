# Tasks

## 1. Error codes and check --json parity

- [x] 1.1 Add `BIZSIM_ERROR_CODES.GATE_FAILED` and `BIZSIM_ERROR_CODES.PROJECTION_INVALID` in `packages/bizsim-pack/src/shared/contracts.ts`
- [x] 1.2 Extend `packages/bizsim-pack/scripts/bsim/commands/check.ts` with `--json` reusing `deriveGateHints()` while keeping default human output and `logs/checks.md` failure audit rows intact
- [x] 1.3 Add `tests/cli/check-json-hints.e2e.ts` proving `bsim check --json` parity with `bizsim_check`, `BIZSIM_GATE_FAILED`, composite gates, pass, legacy v7 skip, and audit row append

## 2. Five deterministic idempotent bsim levers

- [x] 2.1 Lever 1: Export `escapeSourceMdCell` from `src/lib/gates/sources.ts`, add `seedBasisSources()` in `src/lib/basis-render.ts`, and wire `--seed-sources` on `scripts/bsim/commands/basis.ts`
- [x] 2.2 Lever 2: Export `V6_DERIVED_COLUMNS` from `src/lib/methods/what-if.ts`, add `src/lib/scenario-render.ts` (`projectScenarioTables`, `renderScenarioSummaryTable`), and wire `--project` / `--json` on `scripts/bsim/commands/calc.ts`
- [x] 2.3 Lever 3: Move `FINAL_OUTCOME_BY_DISPOSITION` to `src/lib/decisions.ts` (reused by `gates/final.ts`), add `src/lib/scaffold.ts` (`assessment`, `pev`, `candidate`, `final`), and add `scripts/bsim/commands/scaffold.ts`
- [x] 2.4 Lever 4: Export `findBriefAnchoringErrors` from `src/lib/gates/panel.ts`, add `src/lib/panel-render.ts` (`brief`, `tally`), and add `scripts/bsim/commands/panel.ts`
- [x] 2.5 Lever 5: Extend `bsim init` in `scripts/bsim/commands/lifecycle.ts` to read `_run-settings.json` `pace` when `--type` is omitted; add `syncFinalSections()` in `src/lib/brief-render.ts` (re-exported via `src/lib/brief.ts`) and wire `--sync-final` on `scripts/bsim/commands/brief.ts`
- [x] 2.6 Register `panel` and `scaffold` in `scripts/bsim/cli-main.ts`, update `scripts/bsim/README.md`, `src/README.md`, `tests/cli/adversarial-matrix.e2e.ts`, and add 1-line CLI pointers in `presets/lead/skills/{basis,simulate,synthesize,deliver}/SKILL.md`
- [x] 2.7 Add `tests/cli/projection-levers.e2e.ts` covering forward projection, prose preservation, idempotency, and coded negative/malformed errors for all 5 levers
- [x] 2.8 Run `pnpm build:pack` and `pnpm surface:record` to refresh `snapshots/surface/assembled.json`

## 3. Sighting & Finalization

- [x] 3.1 Real entry: exercised real CLI subprocesses via `bsim()` in `tests/cli/check-json-hints.e2e.ts` and `tests/cli/projection-levers.e2e.ts` plus in-process `bizsim_check` parity
- [x] 3.2 Falsifier: verified negative paths fail closed with coded non-zero exits (drifted `SRC-1` sha256, corrupt `model.json`, pre-H2 `scaffold final`, `--iter 4`, invalid `--lane`, `<3` panel verdicts, `pace="auto"` / corrupt `_run-settings.json`)
- [x] Final verification & archive on master

## Delivery Record

- 外部行为: `bsim check --json` emits `BIZSIM_GATE_FAILED` and `hints[]` derived by the same `deriveGateHints()` used by `bizsim_check`; five idempotent locked section-scoped levers added via `bsim basis --seed-sources`, `bsim calc --project`, `bsim scaffold <assessment|pev|candidate|final>`, `bsim panel <brief|tally>`, `bsim init` (`_run-settings.json` `pace` fallback), and `bsim brief --sync-final`.
- 影响面: `_backlog/issues/2026-12-27-shape-agent-delivery.md`, `docs/reference/extension-catalog.generated.md`, `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`, `packages/bizsim-pack/scripts/bsim/README.md`, `packages/bizsim-pack/scripts/bsim/args.ts`, `packages/bizsim-pack/scripts/bsim/cli-main.ts`, `packages/bizsim-pack/scripts/bsim/commands/basis.ts`, `packages/bizsim-pack/scripts/bsim/commands/brief.ts`, `packages/bizsim-pack/scripts/bsim/commands/calc.ts`, `packages/bizsim-pack/scripts/bsim/commands/check.ts`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`, `packages/bizsim-pack/scripts/bsim/commands/panel.ts`, `packages/bizsim-pack/scripts/bsim/commands/scaffold.ts`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/lib/basis-render.ts`, `packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/brief.ts`, `packages/bizsim-pack/src/lib/decisions.ts`, `packages/bizsim-pack/src/lib/gates/final.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`, `packages/bizsim-pack/src/lib/gates/sources.ts`, `packages/bizsim-pack/src/lib/methods/what-if.ts`, `packages/bizsim-pack/src/lib/panel-render.ts`, `packages/bizsim-pack/src/lib/scaffold.ts`, `packages/bizsim-pack/src/lib/scenario-render.ts`, `packages/bizsim-pack/src/shared/contracts.ts`, `snapshots/surface/assembled.json`, `tests/cli/adversarial-matrix.e2e.ts`, `tests/cli/check-json-hints.e2e.ts`, `tests/cli/projection-levers.e2e.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: CLI exit / schema / gate hint drift / prompt surface drift / projection corruption
- 选层理由: `tests/cli/*.e2e.ts` invokes the real `bsim` CLI subprocess and compares `bizsim_check` in-process; unit-only helpers would miss flag parsing, exit codes, `logs/checks.md` locking, and compiled `lib/bsim-cli.js` parity.
- 台阶: 2
- 实际跑了什么: `pnpm verify:closeout -- --base bce99583` PASS (`verify --strict-warnings` 32/32 gates, report `runtime/reports/verify/2026-12-26T20-42-48-409Z.json`; `test:spec`, `test:e2e`, `test:checks` 123/123 / 1059 tests PASS); `pnpm catalog:gen` synced `docs/reference/extension-catalog.generated.md`; `pnpm surface:record` PASS; independent review `subagent:72e97cff-d4e5-420d-b831-ccd75601e425` APPROVED on `2ada4272` (+ removed redundant empty catch in `panel-render.ts`).
- 证据坐标: `tests/cli/check-json-hints.e2e.ts`, `tests/cli/projection-levers.e2e.ts`, `snapshots/surface/assembled.json`
- 先红检查: initial test runs verified missing `tools.include` capture, `SRC-1`/basis setup, `v14` `--owner operator` guard, `v7..v14` schema range guard, `surface.spec.ts` mismatch before `pnpm surface:record`, and `oxlint` rules before cleanup.
- 未执行的检查: live model replay, `pnpm test:mutants` (settles at release)
- 删除项: 合并移除重复的 `replaceSectionTable` / `emitCliJsonFailure` / `OUTCOME` 副本；无旧 CLI 入口或旧 gate 可删（本次为新增确定性杠杆并复用既有 `deriveGateHints` 与 `FINAL_OUTCOME_BY_DISPOSITION`）。
- 归属文件: `_backlog/issues/2026-12-27-shape-agent-delivery.md`, `docs/reference/extension-catalog.generated.md`, `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`, `packages/bizsim-pack/scripts/bsim/README.md`, `packages/bizsim-pack/scripts/bsim/args.ts`, `packages/bizsim-pack/scripts/bsim/cli-main.ts`, `packages/bizsim-pack/scripts/bsim/commands/basis.ts`, `packages/bizsim-pack/scripts/bsim/commands/brief.ts`, `packages/bizsim-pack/scripts/bsim/commands/calc.ts`, `packages/bizsim-pack/scripts/bsim/commands/check.ts`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`, `packages/bizsim-pack/scripts/bsim/commands/panel.ts`, `packages/bizsim-pack/scripts/bsim/commands/scaffold.ts`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/lib/basis-render.ts`, `packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/brief.ts`, `packages/bizsim-pack/src/lib/decisions.ts`, `packages/bizsim-pack/src/lib/gates/final.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`, `packages/bizsim-pack/src/lib/gates/sources.ts`, `packages/bizsim-pack/src/lib/methods/what-if.ts`, `packages/bizsim-pack/src/lib/panel-render.ts`, `packages/bizsim-pack/src/lib/scaffold.ts`, `packages/bizsim-pack/src/lib/scenario-render.ts`, `packages/bizsim-pack/src/shared/contracts.ts`, `snapshots/surface/assembled.json`, `tests/cli/adversarial-matrix.e2e.ts`, `tests/cli/check-json-hints.e2e.ts`, `tests/cli/projection-levers.e2e.ts`

## Deviation Register

- Archive note (`docs/reference/spec-trace.md` NOT modified pre-archive so `map-guard` and `spec-trace.spec.ts` stay green before delta merge): add this exact proof row at archive time:
  `| agent/orchestration | Deterministic bsim projection and scaffold levers automate copy-bound artifacts | \`tests/cli/projection-levers.e2e.ts\` :: lever 1: bsim basis --seed-sources seeds SRC-1 and manifest blind spots idempotently while preserving prose |`
  (Existing `run/gates` requirement `bsim check evaluates one named gate and audits failures` already has its proof row in `docs/reference/spec-trace.md`; optionally add/keep coverage noting `tests/cli/check-json-hints.e2e.ts` :: `bsim check --json matches bizsim_check hints and emits BIZSIM_GATE_FAILED while keeping audit log and default output`.)
