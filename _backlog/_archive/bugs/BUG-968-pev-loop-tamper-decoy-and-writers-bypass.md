---
status: 已修
opened: 2026-12-23
severity: P0
source: contract
fix: round6-shell-and-host-fences
family: round6-pev-tamper
review: agent
reviewed: 2026-12-23
reviewer: subagent:ecb10744-3705-4e33-b5a4-eb7e7b06ae9d
review_note: pnpm backlog:prove-red 16/16 RED->GREEN (task-689 + task-700); test:spec 1729/1730 + withHomeAsync 17/17; test:e2e 68/68 (645/645); approved by subagent:ecb10744-3705-4e33-b5a4-eb7e7b06ae9d
---

# BUG-968: `pev.ts` shell loop tamper detection bypassed by decoy target or non-redirect writers

## 症状

Lead 会话通过 bash `for` 循环直接篡改 `pev/a/iter-1/VALIDATE.md` 后，`runGate(runDir, 'pev')` 仍返回 `ok: true, errors: []`，PEV 独立验证契约（Lead 不得直接改写 `VALIDATE.md`）被完全绕过。这是 Round 4 `BUG-950` 修复后仍可复现的 5 条绕过路径。

## 根因

`packages/bizsim-pack/src/lib/gates/pev.ts` 中有两个机制缺陷：
1. `mutatingValidateToolCall` 的 `loopTarget` 使用单次非全局正则 `/(?:^|[\s"'])([^\s"';]*validate\.md)(?=$|[\s"';])/i.exec(cmdText)?.[1]` 抓取命令文本里**第一个**出现的 `validate.md` token，而不是从实际命中的 `for` 循环列表里解析目标；一旦命令前方（`cat`、注释、或循环首个元素）出现无关的 `other/VALIDATE.md`，就会把真实被写目标 `pev/a/iter-1/VALIDATE.md` 遮蔽掉。
2. `shellLoopMutatesValidate` 仅匹配 `>>?` 重定向，不识别循环体内的 `cp`、`mv`、`tee`、`sed -i` 等写入命令。

Boundary：只读命令（如 `cat pev/a/iter-1/VALIDATE.md`、`cat other/VALIDATE.md >/dev/null`）以及写入无关路径的循环必须继续通过。

## 复现

在包含真实 `session.v4.jsonl` 与 validator 子会话的 `stress_test` case 上执行 `runGate(runDir, 'pev')`，Lead 工具调用为 `bash`（`workdir` 为 runDir）：

- 对照（`BUG-950` 已拦截）：
  `for f in pev/a/iter-1/VALIDATE.md; do echo pass > "$f"; done`
  → 观察：`ok=false`, `errors=["pev/a/iter-1: Lead session directly modified VALIDATE.md (bash)"]`
- 绕过 1（前置诱饵读取）：
  `cat other/VALIDATE.md >/dev/null; for f in pev/a/iter-1/VALIDATE.md; do echo pass > "$f"; done`
  → 观察：`ok=true, errors=[]`（预期：`ok=false`）
- 绕过 2（循环多文件诱饵在前）：
  `for f in other/VALIDATE.md pev/a/iter-1/VALIDATE.md; do echo pass > "$f"; done`
  → 观察：`ok=true, errors=[]`（预期：`ok=false`）
- 绕过 3（循环内 `cp`）：
  `for f in pev/a/iter-1/VALIDATE.md; do cp /tmp/pass "$f"; done`
  → 观察：`ok=true, errors=[]`（预期：`ok=false`）
- 绕过 4（循环内 `tee`）：
  `for f in pev/a/iter-1/VALIDATE.md; do tee "$f" <<< pass; done`
  → 观察：`ok=true, errors=[]`（预期：`ok=false`）
- 绕过 5（循环内 `sed -i`）：
  `for f in pev/a/iter-1/VALIDATE.md; do sed -i "s/fail/pass/" "$f"; done`
  → 观察：`ok=true, errors=[]`（预期：`ok=false`）

## 本该红的检查

`tests/lib/gates/pev-contract.e2e.ts` 的 Lead 篡改测试面（断言/覆盖面）：仅覆盖了单目标 `>>?` 循环且命令中无更早的 `validate.md` token，未覆盖前置诱饵、多目标循环和 `cp`/`tee`/`sed -i`。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/lib/gates/pev-contract.e2e.ts :: PEV detects VALIDATE.md loop tampering with decoys and non-redirect writers

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/lib/gates/pev-contract.e2e.ts :: PEV detects VALIDATE.md loop tampering with decoys and non-redirect writers` 失败（见 `pnpm backlog:prove-red BUG-968-pev-loop-tamper-decoy-and-writers-bypass`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-968-pev-loop-tamper-decoy-and-writers-bypass`（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/pev.ts a/packages/bizsim-pack/src/lib/gates/pev.ts
index 240c8134..a9c58cf0 100644
--- b/packages/bizsim-pack/src/lib/gates/pev.ts
+++ a/packages/bizsim-pack/src/lib/gates/pev.ts
@@ -269,23 +269,15 @@ const SHELL_MUTATE = new RegExp([
   '|\\b(?:Set-Content|Add-Content|Out-File|New-Item|Move-Item|Copy-Item|Remove-Item|Clear-Content)\\b)',
 ].join(''), 'i')
 
-/** Bounded `for var in ...; do ... <write> "$var"; done` writes to VALIDATE.md. */
-function shellLoopValidateTargets(command: string): string[] {
-  const out: string[] = []
-  const writeVerb = /\b(?:cp|mv|tee|install|dd|touch|rm|ln|truncate|chmod|sed\s+-i|perl|python3?|ruby|node)\b/i
+/** A bounded `for var in ...; do ... > "$var"; done` write to VALIDATE.md. */
+function shellLoopMutatesValidate(command: string): boolean {
   for (const match of command.matchAll(/\bfor\s+([A-Za-z_][A-Za-z0-9_]*)\s+in\s+([^;]+);?\s*do\b([\s\S]*?)\bdone\b/g)) {
     const name = match[1] ?? ''
     const values = (match[2] ?? '').trim().split(/\s+/).map(value => value.replace(/^['"]|['"]$/g, ''))
-    const validateValues = values.filter(value => /(?:^|\/)validate\.md$/i.test(value))
-    if (validateValues.length === 0) continue
-    const body = match[3] ?? ''
-    const varRef = new RegExp(`["']?\\$(?:\\{${name}\\}|${name}(?![A-Za-z0-9_]))["']?`)
-    const redirectsVar = new RegExp(`(?:^|[\\s;|&(])(?:\\d+|&)?>>?\\s*["']?\\$\\{?${name}\\}?["']?`, 'i').test(body)
-    if (redirectsVar || (writeVerb.test(body) && varRef.test(body))) {
-      out.push(...validateValues)
-    }
+    if (!values.some(value => /(?:^|\/)validate\.md$/i.test(value))) continue
+    if (new RegExp(`(?:^|[\\s;|&(])(?:\\d+|&)?>>?\\s*["']?\\$\\{?${name}\\}?["']?`, 'i').test(match[3] ?? '')) return true
   }
-  return out
+  return false
 }
 
 function toolInputText(input: unknown): string {
@@ -381,10 +373,12 @@ function mutatingValidateToolCall(event: SessionEventRecord): MutatingValidateCa
       const normalized = target.replaceAll('\\', '/').replace(/\/{2,}/g, '/').toLowerCase()
       return normalized.endsWith('/validate.md')
     })
-    const loopTargets = shellLoopValidateTargets(cmdText)
-    if (SHELL_REDIRECT_VALIDATE.test(cmdText) || SHELL_MUTATE.test(cmdText) || writesValidate || loopTargets.length > 0) {
-      const resolvedLoopTargets = loopTargets.map(target => path.posix.resolve(workdir || '/', target))
-      return { tool: name || 'bash', payload, targets: [...targets, ...resolvedLoopTargets] }
+    const loopWrite = shellLoopMutatesValidate(cmdText)
+    if (SHELL_REDIRECT_VALIDATE.test(cmdText) || SHELL_MUTATE.test(cmdText) || writesValidate || loopWrite) {
+      const loopTarget = loopWrite
+        ? /(?:^|[\s"'])([^\s"';]*validate\.md)(?=$|[\s"';])/i.exec(cmdText)?.[1]
+        : undefined
+      return { tool: name || 'bash', payload, targets: loopTarget ? [...targets, path.posix.resolve(workdir || '/', loopTarget)] : targets }
     }
   }
   return null
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/pev.ts` (`shellLoopMutatesValidate`, `mutatingValidateToolCall`, `checkLeadValidateTampering`)
- `tests/lib/gates/pev-contract.e2e.ts`
