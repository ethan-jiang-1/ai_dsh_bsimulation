---
status: 修就绪
opened: 2026-12-21
severity: P2
source: contract
fix: 2026-12-21-round3-case-truth-hardening
family: round3-case-truth-hardening
---

# BUG-909: An agent-run bsim rerun erases a human review_route stop

## 症状

openspec/specs/run/protocol/spec.md — "The review route is a human decision": at `reviewed`, the human SHALL record `review_route` with option `finalize`, `candidates` ..., or `stop`. `stop` SHALL leave the run at `reviewed`.

After a human records `review_route stop` at reviewed, an agent-run `bsim rerun` exits 0, moves the run to `basis` and iteration 1, and rotates the stop row to history. No new human decision is required. Observed `stop: 0 phase reviewed` → `rerun-after-stop: 0 phase basis iter 1`. (Contract reading is arguable: the spec sentence on stop names candidates/closed blocking; reported P2.)

## 根因

`commands/rerun.ts` L29-34 checks only `phase ∈ {simulated, reviewed, validated}` and `status ∉ {blocked, superseded}`; it never reads the latest `review_route`. Its rotation of `decisions/` drops the stop row (only frame_run and research_approve are carried).

## 复现

`npx tsx runtime/round3-hunt/state-protocol/explore-stop-rerun.ts`

## 本该红的检查

The state-sequence walk covers review_route stop only through the advance route check (`reviewRouteProblem`); `review-route.spec.ts` tests candidates/closed targets only. No stop → rerun assertion.

## 修复编组

- 编组: cluster
- 共同契约: case truth 必须与 authored truth 一致、fail closed、失败无残留：client 投影、host 服务、CLI 生命周期、协议证据、grammar/gates 与仓库工具链只报告实际跑过/实际存在的证据，派生与判定等于权威状态。
- 同组: BUG-908-rerun-watermark-null-publish
- 不并组: Round 3 其他 2 个 cluster（shell / parser）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/review-route.spec.ts :: rerun does not erase a human review_route stop
- 必须保持：rerun from simulated/reviewed without a stop stays allowed.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`
- `packages/bizsim-pack/src/lib/decisions.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

