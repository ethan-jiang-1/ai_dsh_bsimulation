---
status: 已修
opened: 2026-12-20
severity: P0
source: contract
fix: 2026-12-20-host-tool-guard-boundary
family: host-tool-guard-boundary
review: agent
reviewed: 2026-12-20
reviewer: subagent:hostguard-reviewer
review_note: backlog:prove-red BUG-810-shell-double-quote-escape-desync RED then GREEN; independent review subagent:hostguard-reviewer APPROVED
---

# BUG-810: `\"` 双引号转义失同步导致 Shell 语句切分与写保护绕过

## 症状

CHARTER 单一写者（`state.json`）与 deliverables 保护边界。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

引号状态机未正确处理双引号内的 `\"` 转义，使后续真实写入语句被吞入「引号字符串」内。

定位：[shell.ts](../../packages/bizsim-pack/src/lib/shell.ts#L15)（`shellStatements`）· [shell.ts](../../packages/bizsim-pack/src/lib/shell.ts#L501)（`shellPipelines`）· [egress.ts](../../packages/bizsim-pack/src/hitl/egress.ts#L1157)（`normalizeShellCommand`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C1` — Shell 写边界与 ParseGap 统一。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-01 [P0] d1=null d2=null t3=[] bashState=true bashFinal=true`（`answersWriteDecision` 返回 `null`、`shellWriteTargets` 返回 `[]`，而真实 `/bin/bash` 均已改写 `state.json` 与 `FINAL.md`）。
```

## 本该红的检查

- 现有 `tests/hitl/bash-differential.e2e.ts` 的 27 条攻击样本以及 `tests/hitl/egress.spec.ts` / `tests/hitl/write-fence-matrix.spec.ts` 未包含这个输入或参数形状；写围栏守卫没有对应红测，故漏掉。
- 修就绪时须先在建议泳道（`tests/hitl/bash-differential.e2e.ts`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: One shell argument model resolves every write and egress question before execution: quotes, escapes, expansions and interpreters name the same targets the host guard enforces.
- 同组: BUG-810-shell-double-quote-escape-desync, BUG-811-shell-backslash-normalization-bypass, BUG-812-bash-workdir-ignored-by-guards, BUG-814-shell-expansion-archive-write-bypass, BUG-815-shell-cli-write-primitive-bypass, BUG-816-shell-egress-restricted-sibling-leak, BUG-818-shell-parser-three-way-divergence
- 不并组: BUG-813, BUG-817, BUG-819, BUG-820（另属 role、checkpoint 与 retry guard 契约）
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/hitl/round1-host-guard-boundary.spec.ts` :: a double-quoted escaped quote cannot desync the shell fence from real bash
- 必须保持绿色：既有 `tests/hitl/write-fence-matrix.spec.ts`、`tests/hitl/egress.spec.ts`、`tests/hitl/bash-differential.e2e.ts`、`tests/lib/host/host-role-guards.spec.ts` 的合法读写与角色边界样本，以及普通 `work/` 写入。

## 红绿证据

- 先红: 修复前 answersWriteDecision 对双引号转义后的 state.json 写入与 doctored publish 返回 null，shellWriteTargets 对 FINAL 写入返回 []；首轮 `tests/hitl/round1-host-guard-boundary.spec.ts` 11/11 红。
- 后绿: 修复后该命名回归通过；`tests/hitl` 与 `tests/lib/host` 全量 21 files / 214 tests 通过。
- 变异: `pnpm backlog:prove-red BUG-810-shell-double-quote-escape-desync` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/lib/shell.ts b/packages/bizsim-pack/src/lib/shell.ts
index 7f9a1394..eb0fc0b2 100644
--- a/packages/bizsim-pack/src/lib/shell.ts
+++ b/packages/bizsim-pack/src/lib/shell.ts
@@ -32,13 +32,6 @@ export function shellStatements(command: string): string[][] {
   for (let index = 0; index < command.length; index += 1) {
     const char = command[index] ?? ''
     if (quote !== '') {
-      const escaped = doubleQuotedEscapeAt(command, index, quote, char)
-      if (escaped !== null) {
-        index = escaped.index
-        word += escaped.text
-        quoted = true
-        continue
-      }
       if (char === quote) quote = ''
       else word += char
       quoted = true
@@ -101,19 +94,6 @@ export function shellStatements(command: string): string[][] {
   return statements
 }
 
-function doubleQuotedEscapeAt(
-  command: string,
-  index: number,
-  quote: string,
-  char: string,
-): { readonly index: number; readonly text: string } | null {
-  if (quote !== '"' || char !== '\\' || index + 1 >= command.length) return null
-  const next = command[index + 1] ?? ''
-  if (next === '\n') return { index: index + 1, text: '' }
-  const special = next === '"' || next === '\\' || next === '$' || next === '`'
-  return { index: index + 1, text: special ? next : `\\${next}` }
-}
-
 function isRedirectionJoiner(command: string, index: number, char: string): boolean {
   if (char === '|') return index > 0 && command[index - 1] === '>'
   return char === '&' && (command[index + 1] === '>' || (index > 0 && command[index - 1] === '>'))
@@ -593,11 +573,6 @@ export function shellPipelines(command: string): string[] {
     const char = command[index] ?? ''
     if (quote !== '') {
       current += char
-      if (quote === '"' && char === '\\' && index + 1 < command.length) {
-        current += command[index + 1] ?? ''
-        index += 1
-        continue
-      }
       if (char === quote) quote = ''
       continue
     }
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[shell.ts](../../packages/bizsim-pack/src/lib/shell.ts#L15)（`shellStatements`）· [shell.ts](../../packages/bizsim-pack/src/lib/shell.ts#L501)（`shellPipelines`）· [egress.ts](../../packages/bizsim-pack/src/hitl/egress.ts#L1157)（`normalizeShellCommand`）
- 永久回归落点：`tests/hitl/round1-host-guard-boundary.spec.ts` :: a double-quoted escaped quote cannot desync the shell fence from real bash
