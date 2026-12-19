---
status: 已修
opened: 2026-12-20
severity: P0
source: contract
fix: 2026-12-20-protocol-evidence-integrity
family: protocol-evidence-integrity
review: agent
reviewed: 2026-12-20
reviewer: subagent:efg-reviewer
review_note: backlog:prove-red BUG-844-pev-lead-v4-string-arguments-tamper-blind RED then GREEN; independent review subagent:efg-reviewer APPROVED
---

# BUG-844: 真实 DSH v4 字符串 `data.arguments` 下 PEV Lead 篡改 `VALIDATE.md` 完全失明

## 症状

Lead 不得直接修改 `pev/*/iter-*/VALIDATE.md`，一旦发生 PEV 门禁必须失败。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

真实 DSH v4 `tool/call` 事件中 `data.arguments` 为 JSON 字符串，而 `mutatingValidateToolCall` 用 `isRecord(rawInput)` 提取 `file_path` 与 `workdir`，对字符串参数恒返回 `{}` / `''`，导致无论 `write` 还是带 `workdir` 的 `bash` 篡改均放行 `ok: true`。

定位：[gates/pev.ts](../../packages/bizsim-pack/src/lib/gates/pev.ts#L329)（`mutatingValidateToolCall`）· [gates/pev.ts](../../packages/bizsim-pack/src/lib/gates/pev.ts#L383)（`checkLeadValidateTampering`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C7` — 协议状态机、发布回执与 PEV 证据。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-36 [P0] writeStringArgs={"gate":"pev","name":"pev","ok":true,"errors":[]} bashWorkdirStringArgs={"gate":"pev","name":"pev","ok":true,"errors":[]}`。
```

## 本该红的检查

- 现有 publish / research / PEV / 状态机测试没有覆盖这个状态序列（rerun 后旧回执、撤销/阻断、H2 后 guard、v4 字符串 arguments）；缺永久回归。
- 修就绪时须先在建议泳道（`tests/lib/run / tests/lib/gates`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: Protocol, research, brief, settings, and PEV gates all read the same current state and evidence; revocation, pending critical guards, semantic identity, and schema-string arguments cannot be bypassed.
- 同组: BUG-839-publish-run-stale-receipt-and-null-seq, BUG-840-research-approval-ignores-revocation-block, BUG-841-conditional-go-critical-guard-bypass, BUG-842-question-phase-line-and-compass-drift, BUG-843-source-pipe-digest-settings-retry-bypasses, BUG-844-pev-lead-v4-string-arguments-tamper-blind
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/run/round1-protocol-evidence.spec.ts` :: PEV gate attributes DSH v4 string-argument writes and bash workdir to the Lead
- 必须保持绿色：既有对应的 protocol / publish / research / brief / calc / CLI / trace 套件。

## 红绿证据

- 先红: R1-36 saw DSH v4 string `arguments` for Lead `write` and `bash` with workdir stay invisible to PEV anti-tamper. After the fix both named regressions report `pev` gate false for the Lead evidence.
- 后绿: 命名回归通过；相邻套件结果与命令见本 change 的 `tasks.md`。
- 变异: `pnpm backlog:prove-red BUG-844-pev-lead-v4-string-arguments-tamper-blind` RED→GREEN；下方 reverse patch 只回退本卡修复。

````diff
diff --git b/packages/bizsim-pack/src/lib/gates/pev.ts a/packages/bizsim-pack/src/lib/gates/pev.ts
index c8315e3a..3564d62b 100644
--- b/packages/bizsim-pack/src/lib/gates/pev.ts
+++ a/packages/bizsim-pack/src/lib/gates/pev.ts
@@ -274,21 +274,16 @@ function toolInputText(input: unknown): string {
   return JSON.stringify(input)
 }
 
-function toolArguments(input: unknown): Record<string, unknown> | null {
-  if (isRecord(input)) return input
-  if (typeof input !== 'string' || !input.trim().startsWith('{')) return null
-  try {
-    const parsed: unknown = JSON.parse(input)
-    return isRecord(parsed) ? parsed : null
-  } catch (error) {
-    if (error instanceof SyntaxError) return null
-    throw error
-  }
-}
-
 function shellCommandText(rawInput: unknown, fallbackPayload: string): string {
-  const parsed = toolArguments(rawInput)
-  const obj: unknown = parsed ?? rawInput
+  let obj: unknown = rawInput
+  if (typeof rawInput === 'string' && rawInput.trim().startsWith('{')) {
+    try {
+      const parsed: unknown = JSON.parse(rawInput)
+      if (isRecord(parsed)) obj = parsed
+    } catch {
+      // Malformed/partial JSON string falls back to raw command text inspection.
+    }
+  }
   if (typeof obj === 'string') return obj.replaceAll('\\', '/')
   if (isRecord(obj)) {
     const cmd = obj.command ?? obj.CommandLine
@@ -312,7 +307,7 @@ function normalizeTargetPath(value: string): string {
  */
 function writeToolTargets(input: unknown): string[] {
   const out: string[] = []
-  const record = toolArguments(input) ?? {}
+  const record = isRecord(input) ? input : {}
   // Tool schemas spell the target `file_path`, `path`, or `Path`; compare keys
   // case-insensitively so a schema rename cannot silently un-target the audit.
   const targetKeys = new Set(['file_path', 'filepath', 'path', 'file', 'target'])
@@ -340,19 +335,18 @@ function mutatingValidateToolCall(event: SessionEventRecord): MutatingValidateCa
   const rawInput = msg.input ?? msg.arguments ?? data.arguments ?? data.input ?? data.args
   const payload = toolInputText(rawInput).replaceAll('\\', '/')
   if (!/validate\.md/i.test(payload)) return null
-  const argRecord = toolArguments(rawInput)
-  const strReplaceCommand = argRecord?.command
+  const strReplaceCommand = isRecord(rawInput) ? rawInput.command : undefined
   if ((lower === 'str_replace_editor' && strReplaceCommand !== 'view')
     || WRITE_TOOLS.has(lower)
     || /^(write|edit|patch|replace)/.test(lower)) {
-    return { tool: name || 'write', payload, targets: writeToolTargets(argRecord ?? rawInput) }
+    return { tool: name || 'write', payload, targets: writeToolTargets(rawInput) }
   }
   if (SHELL_TOOLS.has(lower)) {
     const cmdText = shellCommandText(rawInput, payload)
     // A `workdir` or `cd` splits the path in the serialized payload; resolve the
     // statement's real write targets so the attribution cannot be evaded (BUG-741).
-    const workdir = typeof argRecord?.workdir === 'string' && argRecord.workdir.trim() !== ''
-      ? argRecord.workdir.trim()
+    const workdir = isRecord(rawInput) && typeof rawInput.workdir === 'string' && rawInput.workdir.trim() !== ''
+      ? rawInput.workdir.trim()
       : ''
     const targets = shellWriteTargets(cmdText, workdir)
     // Only a call that writes *a* VALIDATE.md counts; a redirect elsewhere
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[gates/pev.ts](../../packages/bizsim-pack/src/lib/gates/pev.ts#L329)（`mutatingValidateToolCall`）· [gates/pev.ts](../../packages/bizsim-pack/src/lib/gates/pev.ts#L383)（`checkLeadValidateTampering`）
- 永久回归落点：`tests/lib/run/round1-protocol-evidence.spec.ts` :: PEV gate attributes DSH v4 string-argument writes and bash workdir to the Lead
