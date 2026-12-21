---
status: 修就绪
opened: 2026-12-21
severity: P2
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
---

# BUG-907: bsim trace --write and a failing bsim check still write a same-schema agent-pack-mismatched case

## 症状

openspec/specs/run/lifecycle/spec.md — "A case records its agent pack and migrates or accepts compat explicitly": when the installed pack differs from the recorded same-schema version, case-local `bin/bsim.mjs` SHALL allowlist only `accept-pack`, `migrate-case`, and `status` ... keeping all other commands refused until `bsim accept-pack` records acceptance. BUG-890 fixed the direct-CLI reading for feedback/block.

Same-schema case whose `state.agent_pack.behaviorDigest` points at another pack: `bsim trace <run> --write` exits 0 and writes TRACE.md; `bsim check --gate structure` exits 1 and appends the FAIL audit row to logs/checks.md. `bsim feedback` on the same case exits 2 (control). Observed trace --write status=0 TRACE.md-written=true; check status=1 audit-row-appended=true.

## 根因

`writeTrace()` (`lib/trace.ts` L703) locks and writes TRACE.md without `assertAgentPack`; `commands/check.ts` L41 appends the FAIL audit row under `withLock` without `assertAgentPack` (runGate itself does not check either).

## 复现

`node runtime/round3-hunt/cli-lifecycle/poc-06-writer-drift.mjs`

## 本该红的检查

BUG-890's `tests/cli/agent-pack-writers.e2e.ts` covers only feedback and block; no per-writer drift matrix over trace --write and check.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/cli/agent-pack-writers.e2e.ts :: trace --write and a failing check refuse an agent-pack mismatch without writing
- 必须保持：The accepted-pack and accept-pack/migrate-case/status fallback paths stay green.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/trace.ts`
- `packages/bizsim-pack/scripts/bsim/commands/check.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

