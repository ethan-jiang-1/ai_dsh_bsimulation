---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
---

# BUG-902: BSIM_CASES is ignored by bsim init / setup (also ingest / adopt): they write instead of the removal refusal

## 症状

openspec/specs/platform/deployment/spec.md — "`BSIM_CASES` and `casesRoot` SHALL fail with a removal message (`bsim adopt` is the explicit import path)." Scenario: WHEN `bsim init` or `bsim setup` ... or sets `BSIM_CASES` THEN the command exits non-zero before writing and names the separation or removal rule.

With `BSIM_CASES=/old/cases`, `bsim init` exits 0 and creates a case; `bsim setup` exits 0 and writes the setup record; `bsim ingest` stages an inbox file; adopt also proceeds. No message names the removed variable. The control `bsim list` exits 2 with "BSIM_CASES was removed in 0.3.0". Observed `init status=0 case-created=true names-BSIM_CASES=false`, `setup status=0 setup-record-written=true`.

## 根因

`init.run` (`scripts/bsim/commands/lifecycle.ts` L45-127) and `setup` (`commands/setup.ts` L139-283) never read `process.env.BSIM_CASES`; only `runs.resolveWorkspace`, `doctor` and `start` contain the check. The write verbs proceed to create a run set / setup record.

## 复现

`node runtime/round3-hunt/cli-lifecycle/poc-01-legacy-bsim-cases.mjs`

## 本该红的检查

Existing `BSIM_CASES` tests (`tests/cli/read-path.e2e.ts:92`, `runs.e2e.ts:265`, `commands-errors.e2e.ts:29`, `start.e2e.ts:72`) cover only list/doctor/start. No init/setup/ingest/adopt negative.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/cli/init-workspace.e2e.ts :: BSIM_CASES is refused before bsim init writes
- 必须保持：`BSIM_CASES` read-path refusal and normal init/setup stay green.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`
- `packages/bizsim-pack/scripts/bsim/commands/setup.ts`
- `packages/bizsim-pack/scripts/bsim/commands/ingest.ts`
- `packages/bizsim-pack/scripts/bsim/commands/adopt.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

