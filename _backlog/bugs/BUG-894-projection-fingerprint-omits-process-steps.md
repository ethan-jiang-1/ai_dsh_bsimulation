---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
---

# BUG-894: projectionFingerprint omits process.steps, so new panel verdicts never refresh useProcess/useStudio

## 症状

openspec/specs/cockpit/ui/spec.md — "Client tracks sync freshness, watches case state files, and derives uniform three-axis situations" / "expand `projectionFingerprint` and `watchWorkspaceFiles` across case state directories"; scenario: middle-state files change → "refreshes via expanded watches and fingerprints".

Writing `panel/verdicts/*.json` flips `process.steps` panel `missing → ran` and `process.verdicts` 0 → 3 (Studio verdicts 0 → 3 too), but `projectionFingerprint` is unchanged, so `useProcess`/`useStudio` never refetch `detail=process`. Observed: `[POC-fp] fpChanged= false stepsChanged= true process.verdicts= 3`; `[POC-useProcess] detail calls after watched change = 1 (expected 2)`; `detail verdicts after watched change = 0 (expected 3)`.

## 根因

`projectionFingerprint` (`client/contract/store.ts` L165-187) has no `process.steps` (nor errors/readErrors). `useProcess` (L451-463) and `useStudio` (`studio-store.ts` L72-84) only refetch when the fingerprint changes. In this transition `run.revision`, audit count and `readiness.state` are unchanged, so the fingerprint is equal and the detail stays stale until a window focus.

## 复现

`npx vitest run --config runtime/round3-hunt/client-contract/vitest.poc.config.ts runtime/round3-hunt/client-contract/fingerprint-panel.spec.ts runtime/round3-hunt/client-contract/useprocess-fingerprint.spec.ts --reporter=verbose`

## 本该红的检查

`tests/contracts/situation-engine.spec.ts` only asserts the fingerprint is sensitive to `run.revision`, `process.refusals` and `audit`. No check that a watched evidence file changing `process.steps` makes `useProcess` refetch; no owner-pair witness between host detail fields and the fingerprint.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/contracts/situation-engine.spec.ts :: a panel verdict write changes the fingerprint and refetches process detail
- 必须保持：Existing fingerprint sensitivity cases and other detail consumers stay green.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/client/contract/store.ts`
- `packages/bizsim-pack/src/client/contract/studio-store.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

