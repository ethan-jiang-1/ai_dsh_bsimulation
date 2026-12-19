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
review_note: backlog:prove-red BUG-811-shell-backslash-normalization-bypass RED then GREEN; independent review subagent:hostguard-reviewer APPROVED
---

# BUG-811: 全局 `\` → `/` 预规范化绕过全部 Shell 守卫与受限研究审批

## 症状

受保护路径写禁令、人工决定文件不可由 Agent 改写、研究审批门禁。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

对 POSIX Shell 命令做全局反斜杠转斜杠替换，使 `sta\te.json`、`hu\man/AN\SWERS.json`、`b\sim decide . --type res\earch_approve --option approve`、`VAL\IDATE.md` 被看成无害路径，而真实 bash 忽略反斜杠直接执行并写入目标文件。

定位：[egress.ts](../../packages/bizsim-pack/src/hitl/egress.ts#L1157)（`normalizeShellCommand`）· [egress.ts](../../packages/bizsim-pack/src/hitl/egress.ts#L1188)（`answersWriteDecision`）· [shell.ts](../../packages/bizsim-pack/src/lib/shell.ts#L363)（`shellWriteTargets`）· [trace-log.ts](../../packages/bizsim-pack/src/host/trace-log.ts#L190)（`isProtectedBashWrite`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C1` — Shell 写边界与 ParseGap 统一。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-02 [P0] d1=null d2=null d3=null d4a=null d4e=null t5=[".../pev/a/iter-1/VAL/IDATE.md"] p5=false bashMut=true/true/true`。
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

- 永久回归: `tests/hitl/round1-host-guard-boundary.spec.ts` :: a backslash-obfuscated path cannot bypass the shell write fence
- 必须保持绿色：既有 `tests/hitl/write-fence-matrix.spec.ts`、`tests/hitl/egress.spec.ts`、`tests/hitl/bash-differential.e2e.ts`、`tests/lib/host/host-role-guards.spec.ts` 的合法读写与角色边界样本，以及普通 `work/` 写入。

## 红绿证据

- 先红: 修复前 sta\te.json、hu\man/AN\SWERS.json、res\earch_approve 与 ap\prove 等反斜杠拼写返回 null，shellWriteTargets 也漏掉 VAL\IDATE.md；首轮 `tests/hitl/round1-host-guard-boundary.spec.ts` 11/11 红。
- 后绿: 修复后该命名回归通过；`tests/hitl` 与 `tests/lib/host` 全量 21 files / 214 tests 通过。
- 变异: `pnpm backlog:prove-red BUG-811-shell-backslash-normalization-bypass` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/hitl/egress.ts b/packages/bizsim-pack/src/hitl/egress.ts
index 1725ccd1..867d7f55 100644
--- a/packages/bizsim-pack/src/hitl/egress.ts
+++ b/packages/bizsim-pack/src/hitl/egress.ts
@@ -1205,6 +1156,7 @@ function restrictedCaseOf(cases: readonly string[]): Record<string, unknown> | n
 
 function normalizeShellCommand(command: string): string {
   return command
+    .replaceAll('\\', '/')
     .replace(/\/(?:\.\/)+/g, '/')
     .replace(/\/{2,}/g, '/')
 }
diff --git a/packages/bizsim-pack/src/lib/shell.ts b/packages/bizsim-pack/src/lib/shell.ts
index 7f9a1394..acc6e502 100644
--- a/packages/bizsim-pack/src/lib/shell.ts
+++ b/packages/bizsim-pack/src/lib/shell.ts
@@ -469,7 +384,7 @@ export function shellWriteTargets(command: string, baseDir: string): string[] {
   for (const stage of pipelineConsumers(command)) {
     for (const literal of stage.sources) targets.push(resolve(literal))
   }
-  for (const statement of shellStatements(command)) {
+  for (const statement of shellStatements(command.replaceAll('\\', '/'))) {
     for (const word of statement) {
       const assignment = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(word)
       if (assignment?.[1] !== undefined) vars.set(assignment[1], expand(assignment[2] ?? ''))
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[egress.ts](../../packages/bizsim-pack/src/hitl/egress.ts#L1157)（`normalizeShellCommand`）· [egress.ts](../../packages/bizsim-pack/src/hitl/egress.ts#L1188)（`answersWriteDecision`）· [shell.ts](../../packages/bizsim-pack/src/lib/shell.ts#L363)（`shellWriteTargets`）· [trace-log.ts](../../packages/bizsim-pack/src/host/trace-log.ts#L190)（`isProtectedBashWrite`）
- 永久回归落点：`tests/hitl/round1-host-guard-boundary.spec.ts` :: a backslash-obfuscated path cannot bypass the shell write fence
