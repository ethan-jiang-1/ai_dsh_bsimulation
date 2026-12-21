---
status: 调查中
opened: 2026-12-21
severity: P1
source: contract
fix: none
family: none
---

# BUG-869: legacy v9 state with non-string agent_pack name/version makes pack/record/structure gate crash

## 症状

`state.json` 为 v9 且 `agent_pack = { name: {toString:null}, version: 1, digest: 'a'*64 }` 时：

```text
checkAgentPack direct -> THREW TypeError: Cannot convert object to primitive value
checkRecord direct     -> THREW TypeError
runGate('all')         -> structure/pack/record: gate crashed: Cannot convert object to primitive value
```

违反 gates spec「SHALL NOT … gate crashed: …」；`state.json` 的合法形状本应被 gate 以数据拒绝，而不是崩在身份文案拼接上。

## 根因

`state.ts validatePackAndMigration` 只对 `run_schema_version >= 10` 强制 `isAgentPack`，v9 state 可携带任意 `agent_pack.name/version`。`describeAgentPack`（`pack-id.ts`）和 `checkRecord`（`record.ts`）在错误/说明行里把 `recorded.name` / `expected.agent_pack_name` 模板插值，`{toString:null}` 触发 `Cannot convert object to primitive value`；`evaluateGate` 不是 GrammarError/ArtifactReadError → `gate crashed:`。state 的 wrong-type 矩阵只测了 phase/run_type。

## 复现

`pnpm exec tsx runtime/round2-hunt/gate-totality/poc.ts`（F7 段）

## 本该红的检查

hostile-artifact 矩阵没有 legacy v9 `agent_pack` 身份形状，也没有 `{toString:null}` 这类 JSON 值；缺 state 字段的逐字段 wrong-type 覆盖。

## 修复编组

- 编组: solo
- 不并组: none

## 修好判据

- 永久回归: `tests/lib/gates/hostile-artifact-matrix.spec.ts` :: `legacy v9 agent_pack wrong types return gate data`
- 必须保持：v9 合法 agent_pack 的 pack/record 判定。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/state.ts`（`validatePackAndMigration`）
- `packages/bizsim-pack/src/lib/pack-id.ts`（`describeAgentPack`）
- `packages/bizsim-pack/src/lib/gates/record.ts` / `agent-pack.ts`
- 契约：`openspec/specs/run/gates/spec.md`
