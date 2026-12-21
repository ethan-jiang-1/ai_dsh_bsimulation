---
status: 已修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r2-reviewer
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-869-legacy-v9-agentpack-type-crash RED then GREEN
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

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/gates/round2-gate-totality.spec.ts` :: `legacy v9 agent_pack wrong types return gate data`
- 必须保持：v9 合法 agent_pack 的 pack/record 判定。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "legacy v9 agent_pack wrong types return gate data" tests/lib/gates/round2-gate-totality.spec.ts` -> checkAgentPack must not throw on a legacy agent_pack: Cannot convert object to primitive value
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-869-legacy-v9-agentpack-type-crash` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/state.ts a/packages/bizsim-pack/src/lib/state.ts
index 3fbc37f0..30a3bfac 100644
--- b/packages/bizsim-pack/src/lib/state.ts
+++ a/packages/bizsim-pack/src/lib/state.ts
@@ -268,11 +268,6 @@ function validateLanguageAndSimulation(state: Record<string, unknown>): void {
 }
 
 function validatePackAndMigration(state: Record<string, unknown>): void {
-  if (state.agent_pack !== null && state.agent_pack !== undefined && !isAgentPack(state.agent_pack)) {
-    // A present agent_pack is an identity tuple at every schema: legacy v9 was
-    // the hole that let non-string name/version reach describeAgentPack.
-    throw new Error('agent_pack must name, version, and digest the pack')
-  }
   if (typeof state.run_schema_version === 'number' && state.run_schema_version >= 10 && !isAgentPack(state.agent_pack)) {
     throw new Error('agent_pack must name, version, and digest the pack for run_schema_version 10')
   }
```

## 修复关联

- `packages/bizsim-pack/src/lib/state.ts`（`validatePackAndMigration`）
- `packages/bizsim-pack/src/lib/pack-id.ts`（`describeAgentPack`）
- `packages/bizsim-pack/src/lib/gates/record.ts` / `agent-pack.ts`
- 契约：`openspec/specs/run/gates/spec.md`
