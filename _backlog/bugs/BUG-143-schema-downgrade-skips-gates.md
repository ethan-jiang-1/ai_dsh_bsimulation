---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: run-record-integrity
---

# BUG-143: deleting run_schema_version downgrades a v11 run and skips seven gates

## 症状

一个 `run_schema_version: 11` 的 reviewed `decision_review` 运行，删除
`state.json` 的 `run_schema_version` 后：
`record` 返回 `{ok:true, legacy:true}`，`structure` 返回 `{ok:true}`，
`plan`/`review`/`frame`/`sources`/`authorize`/`brief` 全部 `legacy:true` 跳过。
`RUN_RECORD.md` 仍写着 `run_schema_version 11`，`CURRENT.md` 仍写着
`schema: 11`；gate 只信 state 的缺失字段，把 v11 运行降级成 legacy。

## 根因

`checkRecord` 在 `Number.isInteger(state.run_schema_version)` 为 false 时直接
`{ok:true, legacy:true}`；v7+ 的 gate 用 `requires`/`legacy` 判断，state 没有
版本就跳过。没有任何一处把 `RUN_RECORD.md` 的 `run_schema_version` 或
`CURRENT.md` 的 `schema:` 与 state 对照。owner：
`packages/bizsim-pack/src/lib/gates/record.mjs` + `read-state`/gate `requires`
路径（`packages/bizsim-pack/src/lib/check.mjs` / `gates/structure.mjs`）。
boundary：真正的 legacy run（没有 `RUN_RECORD`、没有 v11 字段）仍可 legacy；
有 v11 record/compass 的 state 缺版本要红。证伪：删除版本后 record/plan/review
变红，这个观察就不成立。

## 复现

`node runtime/tmp/explore/contract-first/probe-identity-downgrade.mjs`：
`freshRun({type:'decision_review'})` + `seedReviewed` + `writePanel`，删除
`state.run_schema_version`。Observed：`record ok true legacy`、`structure ok`、
`plan/review/frame/sources/authorize/brief` 全部 legacy 跳过；`all` 只因 PEV/final
红，七个 gate 不再执行。

## 本该红的检查

`record` 的 “caller must not count legacy as satisfied” 与 `run_schema_version`
的 write-once 契约。现有 `run-record.spec.mjs` 覆盖真正的 legacy，没有覆盖
“v11 record/compass 仍在、只删 state 字段”的降级。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-142（the run's records are cross-checked with state）
- 同组: BUG-142-current-md-partial-derived-check（primary）

## 修好判据

- 永久回归: `tests/lib/run/run-record.spec.mjs` :: `a v11 RUN_RECORD with a missing state version is not legacy`
  同时保持真正 legacy、v11 record 字段、CURRENT phase 检查。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/lib/gates/record.mjs` +
`packages/bizsim-pack/src/lib/check.mjs`。同类位置：
[BUG-142](BUG-142-current-md-partial-derived-check.md) 的 CURRENT 也只核 phase。
