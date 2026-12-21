---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
---

# BUG-895: A superseded terminal run is derived as need=running and an active stage

## 症状

openspec/specs/cockpit/ui/spec.md — "The conversation progress strip and the not-ready brief SHALL show the five stages ... The dock SHALL show a waiting tag naming the pending decision, or a tag saying nothing is needed from the human"; scenario: "a stopped run reports a stopped need instead of claiming to be working"; cockpit/projection spec: "offers no answerable decision on a superseded or closed run".

After `block_disposition supersede` (`state.status = superseded`, phase unchanged e.g. `intake`), `deriveStageSpine` returns `need: running`, `stage.frame: active`; `deriveCaseSituation` says stage=intake, owner=agent, fault=none, canAct=true; the dock renders the "In progress · nothing needed from you" (`ambient.needNone`) tag. Observed: `[POC-superseded] run.status= superseded ... spine.need= running ... situation.stage= intake owner= agent`.

## 根因

`deriveStageSpine` (`client/contract/stage-spine.ts` L48-63) and `resolveStage` (`situation.ts` L23-39) read `run.phase` / `ask.hitl` / `refusals` but never `run.status`. For superseded the host `pendingHitl` is null and refusals are empty, so the fallthrough is `running`; `currentStage(intake)` returns the active frame stage.

## 复现

`npx vitest run --config runtime/round3-hunt/client-contract/vitest.poc.config.ts runtime/round3-hunt/client-contract/superseded-spine.spec.ts --reporter=verbose`

## 本该红的检查

`tests/contracts/stage-spine.spec.ts` and `situation-engine.spec.ts` cover phase/hitl/refusals/blocked/stopped but no superseded case. Missing: superseded must not derive need=running / an active stage; the dock must not render ambient.needNone.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/contracts/stage-spine.spec.ts :: a superseded run is not derived as running and has no active stage
- 必须保持：blocked, closed and stopped derivations remain green.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/client/contract/stage-spine.ts`
- `packages/bizsim-pack/src/client/contract/situation.ts`
- `packages/bizsim-pack/src/client/ambient/ambient.tsx`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

