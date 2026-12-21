---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
---

# BUG-899: The retry breaker's read-only exempt list omits bizsim_check and the read-only bizsim_calc preview

## 症状

openspec/specs/platform/host-boundary/spec.md — "Three same-code policy denials or four same-error non-readonly failures ... SHALL trip `BIZSIM_RETRY_CIRCUIT_BREAKER`. Read-only tools stay exempt, and any success, `turn/start`, or `state.json` change resets immediately."

After three same-code policy denials trip the breaker, `bizsim_state` and `read` are allowed but the read-only `bizsim_check` gate tool and the default `bizsim_calc` `write:false` preview are denied `BIZSIM_RETRY_CIRCUIT_BREAKER` (observed). The denial message itself recommends "run a read inspection (e.g. read or bizsim_state)" but the read-only diagnostics a Lead needs are refused.

## 根因

`BREAKER_EXEMPT_TOOLS` (`host/retry-breaker.ts` L28) lists the DSH read tools plus `bizsim_state` only; the guard is name-based and cannot distinguish `bizsim_calc write:false`. `bizsim_check`'s own schema/description says read-only; `bizsim_calc` defaults to a read-only preview.

## 复现

`node_modules/.bin/tsx runtime/round3-hunt/host-services/poc-breaker-readonly-exempt.ts`

## 本该红的检查

`tests/lib/host/host-reanchor-and-breaker.spec.ts` only asserts `read` and `bizsim_state`. No test exercises the other read-only typed tools while tripped and none relates the exempt list to the tool definitions (`isConcurrencySafe`, `bizsim_calc` write:false).

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/host/host-reanchor-and-breaker.spec.ts :: read-only bizsim_check and bizsim_calc preview stay exempt while the breaker is tripped
- 必须保持：Write tools remain denied while tripped; success/turn/state reset behaviour stays.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/host/retry-breaker.ts`
- `packages/bizsim-pack/src/host/typed-tools.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

