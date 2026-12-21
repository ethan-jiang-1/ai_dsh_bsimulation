---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
---

# BUG-905: bsim adopt --move deletes the source case while a live .bsim.lock is held

## 症状

openspec/specs/run/protocol/spec.md — "A case move joins the writer lock": an operation that moves or removes a case bundle (`archive`, `restore`, and `purge`) SHALL hold the writer lock via `withCaseMove`, wait within the lock budget ...; "Concurrent writers SHALL wait up to a deployable lock-wait budget".

With another bsim process holding a live `<caseDir>/.bsim.lock`, `bsim adopt <caseDir> --workspace W --move` exits 0, removes the source directory and its lock, and exposes a copy. `bsim archive` on the same lock refuses with "run is locked by another bsim process". Observed adoptStatus 0 / sourceStillThere false / copyExists true vs archiveStatus 2.

## 根因

`commands/adopt.ts` L45-57 calls `withCaseMove({...})` without `lockSource: true`, then copies with `copyCaseInto` and `removePathForce(resolvedSource, {recursive:true})` with no `withLock`. `archive`/`restore`/`purge` pass `lockSource`.

## 复现

`node runtime/round3-hunt/cli-lifecycle/poc-04-adopt-move-lock.mjs` (sets BSIM_LOCK_WAIT_MS=300, writes a live-pid lock token)

## 本该红的检查

`tests/cli/adopt.e2e.ts` and `tests/cli/concurrency.e2e.ts` have no adopt lock case; the concurrency suite covers archive/restore/purge only.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/cli/concurrency.e2e.ts :: adopt --move waits for or refuses a live writer lock
- 必须保持：An unlocked adopt --move still copies and removes the source; archive/restore/purge lock cases stay green.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/adopt.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

