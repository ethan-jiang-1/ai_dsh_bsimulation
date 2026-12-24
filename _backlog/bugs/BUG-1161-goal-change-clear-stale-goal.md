---
status: 修就绪
opened: 2026-12-25
severity: P1
source: gate
fix: round8-ingest-truth
family: session-trace-read-fidelity
---

# BUG-1161: goal/change clear leaves the cleared goal in summarizeSessionLog, so trace passes a cleared goal

## 症状

DSH `goal/change` 的 tombstone 形状（`operation:'clear'`，带 `cleared`，无 `goal`）被 pack 忽略：
`goalState.current = data.goal` 把 undefined 当成没变，之前的 goal 仍 current。Lead log 的 goal 先
complete 再 clear 后仍报 `goal.phase='complete'`，对已 closed 的 quick_review run 跑
`runGate(runDir,'trace')` 返回 `ok:true, errors:[]`；no-goal 对照则报 `no run goal recorded in the Lead log`。
契约 `openspec/specs/run/gates/spec.md` 要求终态必须有一个当前 `goal/change` goal 且 phase complete。

```text
complete => {"ok":true,"errors":[]}
none => {"ok":false,"errors":["no run goal recorded in the Lead log"]}
complete-then-clear => {"ok":true,"errors":[]}   ← 应等同 none
goal after clear: {"id":"g1","objective":"Ship it","phase":"complete",...}
```

## 根因

`lib/session-log.ts` 的 goal fold 没有处理 `operation:'clear'`，陈旧快照与 `roundsStarted` 都存活。
边界：create/edit/complete 与无 goal 路径是对的。

owner: `packages/bizsim-pack/src/lib/session-log.ts`（goal/change fold）→ `lib/gates/trace.ts`（`checkRunGoal`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/ingest-parsers/t-goal-clear-gate-control.ts
# actual: complete-then-clear => ok:true errors:[]（应如 none 一样红）
```

## 本该红的检查

`tests/lib/evidence/trace.spec.ts` 的 “trace gate requires a completed run goal at close” 只测
missing/active/complete，没有 clear tombstone fixture。

## 修复编组

- 编组: cluster
- 共同契约: Ingest and session evidence readers must read their formats faithfully: goal clear tombstones, indirect PDF content arrays, multiline quoted TSV, escaped GFM cells, fat zstd headers, frozen summary shape, BP budget and CDATA text.
- 同组: BUG-1161, BUG-1162, BUG-1163, BUG-1164, BUG-1165, BUG-1166, BUG-1167, BUG-1168
- 类别: session-trace-read-fidelity
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/lib/run/round8-ingest-truth.spec.ts

## 修好判据

- 永久回归: 待修复时补 —— clear 之后 trace gate 必须等同 no-goal 红。
- 保持绿色: create/edit/complete 与 no-goal 的判定不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/session-log.ts`
- `packages/bizsim-pack/src/lib/gates/trace.ts`
- 来源：Round 8 ingest-parsers hunter。
