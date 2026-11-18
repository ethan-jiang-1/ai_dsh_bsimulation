---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: run-record-integrity
---

# BUG-142: structure checks only CURRENT.md phase, not the rest of its derived state

## 症状

`CURRENT.md` 自己写着 “Derived compass. Do not edit. Regenerate with `bsim status`”，
但 `structure` 只核对 `- phase:` 一行。把 `- status:` 改成 `blocked_by_agent`、
`- language:` 改成 `en`、`- iteration:` 改成 `99` 后，`runGate('structure')` 仍然
`ok:true`，`errors:[]`。模型读到的 compass 与 `state.json` 不一致，gate 不报。

## 根因

[structure.mjs](../../packages/bizsim-pack/src/lib/gates/structure.mjs) 的
`CURRENT.md` 检查只有
`hasLine(read(current), '- phase: ' + state.phase)`；`status`、`language`、
`iteration`、`posture`、`schema`、`active_decision`、`active_candidate` 都没有
和 state 对照。owner：`packages/bizsim-pack/src/lib/gates/structure.mjs`。
boundary：真正的 phase 不匹配仍红；`CURRENT.md` 缺失/额外行不改变现有行为；
派生的其它字段要一致。证伪：改这三个字段让 structure 红，这个观察就不成立。

## 复现

`node runtime/tmp/explore/contract-first/probe-identity-current.mjs`：
`runGate('structure')` → `{ok:true, errors:[]}`；CURRENT.md 保留
`blocked_by_agent` / `en` / `99`，而 state 是 `draft_by_agent` / `zh` / `0`。
探针用真 `freshRun`。

## 本该红的检查

`CURRENT.md` 的“derived”契约。现有 `run-record.spec.mjs` / `state.e2e.mjs`
覆盖 RUN_RECORD 和 phase 派生，没有覆盖 CURRENT 的 status/language/iteration。

## 修复编组

- 编组: cluster
- 共同契约: a run's own records are cross-checked with state — the compass must carry every state-derived field, a RUN_RECORD that declares a version means the state is not legacy, a BP.source note must match state and stay relative, and a register may not carry one id twice.
- 同组: BUG-143-schema-downgrade-skips-gates, BUG-153-bp-source-identity-ungated, BUG-154-assessment-duplicate-d-ids
- 不并组: BUG-151/152/155/156 是 final/panel 的结算与证据（另一 change）；本组是 run 记录/结构的交叉核对。

## 修好判据

- 永久回归: `tests/lib/run/state.e2e.mjs` :: `CURRENT.md must match every derived field, not only phase`
  同时保持 phase mismatch、RUN_RECORD、BP hash、basis freeze 的现有检查。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/lib/gates/structure.mjs`。同类位置：
[BUG-143](BUG-143-schema-downgrade-skips-gates.md) 也是“state 与派生文件不一致时
gate 选择相信 state”。
