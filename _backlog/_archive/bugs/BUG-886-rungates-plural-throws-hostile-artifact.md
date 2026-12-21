---
status: 已修
opened: 2026-12-21
severity: P2
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r2-reviewer
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-886-rungates-plural-throws-hostile-artifact RED then GREEN
---

# BUG-886: runGates (plural) throws on a hostile artifact where runGate returns data

## 症状

legacy state（无 run_schema_version）+ `RUN_RECORD.md` 是目录时：

```text
runGate(runDir, 'brief')  -> {ok:false, errors:["RUN_RECORD.md: is a directory, not a regular file"]}
runGates(runDir, ['brief']) -> THREW Error EISDIR
```

`advance` 也经默认参数路径调用 `runGates(runDir, gates, undefined, …)`。违反 gates spec「A gate that reads a case artifact … SHALL NOT throw to the caller」。

## 根因

`check.ts` 的 `runGates` 签名默认参数 `version = runSchemaVersion(runDir)` 在函数体执行前求值；`runSchemaVersion` 在 legacy state 下会读 `RUN_RECORD.md`（目录 → ArtifactReadError 抛出）。Round 1 只给 `runGate` 包了 try/catch，`runGates` 没有；`advance` 显式传 undefined 又回到这个默认参数。

## 复现

`pnpm exec tsx runtime/round2-hunt/gate-totality/poc.ts`（F4 段）

## 本该红的检查

没有 `runGates` 层的 totality 测试；direct-gate sweep 只测单个 gate 函数与 runGate。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/gates/round2-gate-totality.spec.ts :: `runGates returns data for a legacy run with a directory RUN_RECORD.md`
- 必须保持：正常 runGates 聚合结果。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "runGates returns data for a legacy run with a directory RUN_RECORD.md" tests/lib/gates/round2-gate-totality.spec.ts` -> runGates must return data instead of throwing: RUN_RECORD.md: is a directory, not a regular file
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-886-rungates-plural-throws-hostile-artifact` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/check.ts a/packages/bizsim-pack/src/lib/check.ts
index 1119af6e..acb17226 100644
--- b/packages/bizsim-pack/src/lib/check.ts
+++ a/packages/bizsim-pack/src/lib/check.ts
@@ -142,23 +142,12 @@ function evaluate(
 export function runGates(
   runDir: string,
   gates: readonly string[],
-  version?: number | null,
+  version: number | null = runSchemaVersion(runDir),
   options: GateEvalOptions = {},
 ): GateAggregateResult {
-  let resolvedVersion: number | null
-  if (version !== undefined) resolvedVersion = version
-  else {
-    try {
-      resolvedVersion = runSchemaVersion(runDir)
-    } catch (error) {
-      // The plural entry reads the same state as runGate: a hostile record is
-      // data, never a throw out of the aggregate (BUG-886).
-      return { ok: false, errors: [errorMessageOf(error)], parts: [], legacy: [] }
-    }
-  }
   const parts = gates.flatMap((name): NamedGateResult[] => {
-    if (name === 'all' || name === 'full') return evaluate(runDir, GATE_NAMES, resolvedVersion, options).parts
-    return [evaluateGate(runDir, name, resolvedVersion, options)]
+    if (name === 'all' || name === 'full') return evaluate(runDir, GATE_NAMES, version, options).parts
+    return [evaluateGate(runDir, name, version, options)]
   })
   return {
     ok: parts.every(part => part.ok),
```

## 修复关联

- `packages/bizsim-pack/src/lib/check.ts`（`runGates` 默认参数）
- 契约：`openspec/specs/run/gates/spec.md`
